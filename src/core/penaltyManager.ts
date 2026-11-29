import type { Driver, DriverTelemetry, Flags, Penalty } from "../models/index.js";
import { config } from "./config.js";
import { getYellowSectors } from "./flagManager.js";

export interface ActiveGiveBackIncident {
  offender_number: number;
  victim_numbers: number[];
  sector: number;
  start_time: number;
  deadline: number;
  missing_since: Map<number, number>;
}

export interface CarTrackSnapshot {
  number: number;
  name: string;
  d_race_m: number;
  current_sector: number;
  in_pit: boolean;
  speed_mps: number;
  engine: boolean;
  is_finished: boolean;
}

export type ApplyPenaltyCallback = (
  driverNumber: number,
  infringement: string,
  seconds: number,
) => void;

export class PenaltyManager {
  active_penalty: Penalty | null = null;
  active_penalty_end_time = 0.0;
  private logCb: (msg: string) => void = () => {};
  active_give_backs = new Map<number, ActiveGiveBackIncident>();
  prev_car_positions = new Map<number, number>();

  setLogger(logCb: (msg: string) => void): void {
    this.logCb = logCb;
  }

  reset(): void {
    this.active_penalty = null;
    this.active_penalty_end_time = 0.0;
    this.active_give_backs.clear();
    this.prev_car_positions.clear();
  }

  renumberDriver(oldNumber: number, newNumber: number): void {
    if (oldNumber === newNumber) return;

    const prevPos = this.prev_car_positions.get(oldNumber);
    if (prevPos !== undefined) {
      this.prev_car_positions.delete(oldNumber);
      this.prev_car_positions.set(newNumber, prevPos);
    }

    const offenderInc = this.active_give_backs.get(oldNumber);
    if (offenderInc) {
      this.active_give_backs.delete(oldNumber);
      offenderInc.offender_number = newNumber;
      this.active_give_backs.set(newNumber, offenderInc);
    }

    for (const inc of this.active_give_backs.values()) {
      inc.victim_numbers = inc.victim_numbers.map((v) => (v === oldNumber ? newNumber : v));
      const missingSince = inc.missing_since.get(oldNumber);
      if (missingSince !== undefined) {
        inc.missing_since.delete(oldNumber);
        inc.missing_since.set(newNumber, missingSince);
      }
    }

    if (this.active_penalty && this.active_penalty.number === oldNumber) {
      this.active_penalty.driver_id = newNumber;
      this.active_penalty.number = newNumber;
    }
  }

  applyPenalty(driver: Driver, infringement: string, seconds: number, now: number): void {
    driver.total_penalty_seconds += seconds;
    driver.penalty_log.push({ infringement, seconds, timestamp: now });

    const penaltyText = seconds > 0 ? `+${seconds}s` : "Warning";
    this.logCb(
      `PENALTY: #${driver.number} ${driver.name} - ${infringement} ${penaltyText} (Total: ${driver.total_penalty_seconds}s)`,
    );

    this.active_penalty = {
      driver_id: driver.number,
      driver_name: driver.name,
      number: driver.number,
      infringement,
      penalty_type: penaltyText,
      timestamp: now,
    };
    this.active_penalty_end_time = now + config.PENALTY_DISPLAY_DURATION;
  }

  setGiveBackWarning(
    driver: Driver,
    now: number,
    targetNumber: number | null = null,
    sector = 1,
  ): void {
    driver.give_back_warning = true;
    driver.give_back_timestamp = now;
    driver.give_back_target_number = targetNumber;
    driver.give_back_remaining_seconds = config.GIVE_BACK_WINDOW_SECS;

    this.active_give_backs.set(driver.number, {
      offender_number: driver.number,
      victim_numbers: targetNumber !== null ? [targetNumber] : [],
      sector,
      start_time: now,
      deadline: now + config.GIVE_BACK_WINDOW_SECS,
      missing_since: new Map<number, number>(),
    });

    const tgtStr = targetNumber ? ` to #${targetNumber}` : "";
    this.logCb(`GIVE BACK WARNING: #${driver.number} ${driver.name} - Illegal Overtake${tgtStr}`);

    this.active_penalty = {
      driver_id: driver.number,
      driver_name: driver.name,
      number: driver.number,
      infringement: `Illegal Overtake${tgtStr}`,
      penalty_type: "GIVE BACK POSITION",
      timestamp: now,
    };
    this.active_penalty_end_time = now + config.PENALTY_DISPLAY_DURATION;
  }

  convertGiveBackToPenalty(driver: Driver, now: number): void {
    if (driver.give_back_warning) {
      driver.give_back_warning = false;
      driver.give_back_timestamp = 0.0;
      driver.give_back_target_number = null;
      driver.give_back_remaining_seconds = 0.0;
    }
    this.active_give_backs.delete(driver.number);
    this.applyPenalty(driver, "Illegal Overtake (Not Given Back)", 5, now);
  }

  getGiveBackStatus(carNumber: number, now: number): [boolean, number | null, number] {
    const inc = this.active_give_backs.get(carNumber);
    if (!inc) return [false, null, 0.0];
    const tgt = inc.victim_numbers[0] ?? null;
    const rem = Math.max(0.0, Math.round((inc.deadline - now) * 10) / 10);
    return [true, tgt, rem];
  }

  checkYellowFlagOvertakes(
    now: number,
    flags: Flags,
    cars: Map<number, CarTrackSnapshot>,
  ): boolean {
    let changed = false;
    const yellowSectors = getYellowSectors(flags);

    if (yellowSectors.size > 0) {
      const validCars: Array<{ num: number; car: CarTrackSnapshot; prev: number }> = [];
      for (const [num, car] of cars.entries()) {
        const prev = this.prev_car_positions.get(num);
        if (prev === undefined || prev <= 0 || car.d_race_m <= 0) continue;
        const disp = car.d_race_m - prev;
        if (disp < -10.0 || disp > 300.0) continue;
        validCars.push({ num, car, prev });
      }

      for (const b of validCars) {
        if (b.car.in_pit || b.car.is_finished) continue;
        for (const a of validCars) {
          if (a.num === b.num || a.car.in_pit || a.car.is_finished) continue;
          if (!(b.prev <= a.prev && b.car.d_race_m > a.car.d_race_m)) continue;

          const secB = b.car.current_sector;
          const secA = a.car.current_sector;
          const yellowSec = yellowSectors.has(secB) ? secB : yellowSectors.has(secA) ? secA : 0;
          if (yellowSec === 0) continue;
          if (a.car.speed_mps < config.GIVE_BACK_VICTIM_SLOW_MPS || !a.car.engine) continue;

          const aInc = this.active_give_backs.get(a.num);
          if (aInc && aInc.victim_numbers.includes(b.num)) continue;

          const existingInc = this.active_give_backs.get(b.num);
          if (existingInc) {
            if (!existingInc.victim_numbers.includes(a.num)) {
              existingInc.victim_numbers.push(a.num);
              this.logCb(
                `GIVE BACK WARNING: Car #${b.num} also overtook Car #${a.num} in S${yellowSec} under Yellow Flag. Must drop behind all (${existingInc.victim_numbers.length} cars)!`,
              );
              changed = true;
            }
          } else {
            this.active_give_backs.set(b.num, {
              offender_number: b.num,
              victim_numbers: [a.num],
              sector: yellowSec,
              start_time: now,
              deadline: now + config.GIVE_BACK_WINDOW_SECS,
              missing_since: new Map<number, number>(),
            });
            this.logCb(
              `⚠️ GIVE BACK WARNING: Car #${b.num} (${b.car.name}) illegally overtook Car #${a.num} (${a.car.name}) in Sector ${yellowSec} under Yellow Flag! Give back position within ${config.GIVE_BACK_WINDOW_SECS}s!`,
            );
            changed = true;
          }
        }
      }
    }

    for (const [num, c] of cars.entries()) {
      if (c.d_race_m > 0) {
        this.prev_car_positions.set(num, c.d_race_m);
      }
    }

    return changed;
  }

  monitorActiveGiveBacks(
    now: number,
    cars: Map<number, CarTrackSnapshot>,
    applyPenaltyCb: ApplyPenaltyCallback,
  ): boolean {
    if (this.active_give_backs.size === 0) {
      return false;
    }

    let changed = false;

    for (const [offenderNumber, incident] of Array.from(this.active_give_backs.entries())) {
      const validVictims: number[] = [];
      for (const vNum of incident.victim_numbers) {
        const vCar = cars.get(vNum);
        if (vCar !== undefined) {
          incident.missing_since.delete(vNum);
          if (!vCar.in_pit && !vCar.is_finished) {
            validVictims.push(vNum);
          }
        } else {
          const firstMissing = incident.missing_since.get(vNum) ?? now;
          if (!incident.missing_since.has(vNum)) {
            incident.missing_since.set(vNum, firstMissing);
          }
          if (now - firstMissing < config.GIVE_BACK_MISSING_GRACE_SECS) {
            validVictims.push(vNum);
          } else {
            this.logCb(
              `GIVE BACK WAIVED: Car #${offenderNumber} give-back target Car #${vNum} disconnected (missing > ${config.GIVE_BACK_MISSING_GRACE_SECS.toFixed(0)}s).`,
            );
          }
        }
      }

      if (incident.victim_numbers.length > 0 && validVictims.length === 0) {
        this.logCb(
          `GIVE BACK WAIVED: Car #${offenderNumber} give-back waived (target car entered pit or retired).`,
        );
        this.active_give_backs.delete(offenderNumber);
        changed = true;
        continue;
      }

      incident.victim_numbers = validVictims;

      const offenderCar = cars.get(offenderNumber);
      if (offenderCar !== undefined && incident.victim_numbers.length > 0) {
        const allAhead = incident.victim_numbers.every((vNum) => {
          const vCar = cars.get(vNum);
          return vCar !== undefined && vCar.d_race_m > offenderCar.d_race_m;
        });

        if (allAhead) {
          const lastVictim = incident.victim_numbers[incident.victim_numbers.length - 1]!;
          this.logCb(
            `✅ GIVE BACK SUCCESSFUL: Car #${offenderNumber} returned position to Car #${lastVictim}.`,
          );
          this.active_give_backs.delete(offenderNumber);
          changed = true;
          continue;
        }
      }

      if (now >= incident.deadline) {
        this.logCb(
          `⏱️ GIVE BACK EXPIRED: Car #${offenderNumber} failed to give back position within ${config.GIVE_BACK_WINDOW_SECS}s! +5s Penalty applied.`,
        );
        applyPenaltyCb(
          offenderNumber,
          `Illegal Overtake in S${incident.sector} Yellow Flag (Not Given Back)`,
          5,
        );
        this.active_give_backs.delete(offenderNumber);
        changed = true;
      }
    }

    return changed;
  }

  resetAllPenalties(drivers: Map<number, Driver>): void {
    for (const driver of drivers.values()) {
      driver.total_penalty_seconds = 0;
      driver.penalty_log = [];
      driver.blue_flag = false;
      driver.black_flag = false;
      driver.give_back_warning = false;
      driver.give_back_timestamp = 0.0;
      driver.give_back_target_number = null;
      driver.give_back_remaining_seconds = 0.0;
    }
    this.active_give_backs.clear();
    this.prev_car_positions.clear();
    this.logCb("ALL PENALTIES RESET");
  }

  checkPitSpeedLimit(
    driverId: number,
    driver: Driver | undefined,
    telem: DriverTelemetry,
    now: number,
    applyPenaltyCb?: ApplyPenaltyCallback,
  ): void {
    if (telem.in_pit && telem.speed_mps > config.PIT_SPEED_LIMIT_MPS) {
      if (telem.pit_violation_start === 0.0) {
        telem.pit_violation_start = now;
      }
      if (
        now - telem.pit_violation_start >= config.PIT_VIOLATION_GRACE_SECS &&
        now > telem.pit_penalty_cooldown
      ) {
        const speedMph = Math.round(telem.speed_mps * 2.23694);
        const limitMph = Math.round(config.PIT_SPEED_LIMIT_MPS * 2.23694);
        const reason = `Pit Lane Speeding (${speedMph} MPH > ${limitMph} MPH)`;
        if (applyPenaltyCb) {
          applyPenaltyCb(driverId, reason, config.PIT_PENALTY_SECONDS);
        } else if (driver) {
          this.applyPenalty(driver, reason, config.PIT_PENALTY_SECONDS, now);
        }
        telem.pit_violation_start = 0.0;
        telem.pit_penalty_cooldown = now + config.PIT_PENALTY_COOLDOWN_SECS;
      }
    } else {
      telem.pit_violation_start = 0.0;
    }
  }

  checkJumpStart(
    sequenceStartTime: number,
    isGreen: boolean,
    driverId: number,
    driver: Driver | undefined,
    telem: DriverTelemetry,
    now: number,
    applyPenaltyCb?: ApplyPenaltyCallback,
  ): void {
    if (
      sequenceStartTime > 0.0 &&
      !isGreen &&
      telem.speed_mps > config.JUMP_START_SPEED_THRESHOLD_MPS &&
      !telem.has_jump_started
    ) {
      const reason = `Jump Start (Speed > ${config.JUMP_START_SPEED_THRESHOLD_MPS} m/s before Green Flag)`;
      if (applyPenaltyCb) {
        applyPenaltyCb(driverId, reason, config.JUMP_START_PENALTY_SECONDS);
      } else if (driver) {
        this.applyPenalty(driver, reason, config.JUMP_START_PENALTY_SECONDS, now);
      }
      telem.has_jump_started = true;
    }
  }

  clearActivePenalty(): void {
    this.active_penalty = null;
    this.active_penalty_end_time = 0.0;
  }
}
