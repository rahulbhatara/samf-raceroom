import type { Driver, DriverTelemetry, Flags, Penalty } from "../models/index.js";
import { config } from "./config.js";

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

  applyPenalty(driver: Driver, infringement: string, seconds: number, now: number): void {
    driver.total_penalty_seconds += seconds;
    driver.penalty_log.push({
      infringement,
      seconds,
      timestamp: now,
    });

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
    driver.give_back_remaining_seconds = 10.0;

    const victimList = targetNumber !== null ? [targetNumber] : [];
    this.active_give_backs.set(driver.number, {
      offender_number: driver.number,
      victim_numbers: victimList,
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
    if (inc) {
      const tgt = inc.victim_numbers.length > 0 ? inc.victim_numbers[0]! : null;
      const rem = Math.max(0.0, Math.round((inc.deadline - now) * 10) / 10);
      return [true, tgt, rem];
    }
    return [false, null, 0.0];
  }

  checkYellowFlagOvertakes(
    now: number,
    flags: Flags,
    cars: Map<number, CarTrackSnapshot>,
  ): boolean {
    let changed = false;

    const yellowSectors = new Set<number>();
    if (flags.sector_1) yellowSectors.add(1);
    if (flags.sector_2) yellowSectors.add(2);
    if (flags.sector_3) yellowSectors.add(3);
    if (flags.yellow_flag && yellowSectors.size === 0) {
      yellowSectors.add(1);
      yellowSectors.add(2);
      yellowSectors.add(3);
    }

    if (yellowSectors.size === 0) {
      for (const [num, c] of cars.entries()) {
        if (c.d_race_m > 0) {
          this.prev_car_positions.set(num, c.d_race_m);
        }
      }
      return false;
    }

    const allItems = Array.from(cars.entries());
    const contenders = allItems.filter(([, car]) => yellowSectors.has(car.current_sector));

    for (const [numB, carB] of contenders) {
      const prevB = this.prev_car_positions.get(numB);
      if (prevB === undefined) {
        continue;
      }
      const currB = carB.d_race_m;
      if (prevB <= 0 || currB <= 0) {
        continue;
      }

      const dispB = currB - prevB;
      if (dispB < -10.0 || dispB > 300.0) {
        continue;
      }

      for (const [numA, carA] of allItems) {
        if (numA === numB) {
          continue;
        }
        const prevA = this.prev_car_positions.get(numA);
        if (prevA === undefined) {
          continue;
        }
        const currA = carA.d_race_m;
        if (prevA <= 0 || currA <= 0) {
          continue;
        }

        const dispA = currA - prevA;
        if (dispA < -10.0 || dispA > 300.0) {
          continue;
        }

        if (prevB <= prevA && currB > currA) {
          const secB = carB.current_sector;
          const secA = carA.current_sector;
          if (yellowSectors.has(secB) || yellowSectors.has(secA)) {
            if (!carB.in_pit && !carA.in_pit) {
              if (
                carA.speed_mps < config.GIVE_BACK_VICTIM_SLOW_MPS ||
                !carA.engine ||
                carA.is_finished
              ) {
                continue;
              }

              const aInc = this.active_give_backs.get(numA);
              if (aInc && aInc.victim_numbers.includes(numB)) {
                continue;
              }

              const existingInc = this.active_give_backs.get(numB);
              if (existingInc) {
                if (!existingInc.victim_numbers.includes(numA)) {
                  existingInc.victim_numbers.push(numA);
                  this.logCb(
                    `GIVE BACK WARNING: Car #${numB} also overtook Car #${numA} in S${secB} under Yellow Flag. Must drop behind all (${existingInc.victim_numbers.length} cars)!`,
                  );
                  changed = true;
                }
              } else {
                this.active_give_backs.set(numB, {
                  offender_number: numB,
                  victim_numbers: [numA],
                  sector: secB,
                  start_time: now,
                  deadline: now + config.GIVE_BACK_WINDOW_SECS,
                  missing_since: new Map<number, number>(),
                });
                this.logCb(
                  `⚠️ GIVE BACK WARNING: Car #${numB} (${carB.name}) illegally overtook Car #${numA} (${carA.name}) in Sector ${secB} under Yellow Flag! Give back position within 10s!`,
                );
                changed = true;
              }
            }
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
    applyPenaltyCb: (offenderNumber: number, infringement: string, seconds: number) => void,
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
          let firstMissing = incident.missing_since.get(vNum);
          if (firstMissing === undefined) {
            firstMissing = now;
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
        let allAhead = true;
        for (const vNum of incident.victim_numbers) {
          const vCar = cars.get(vNum);
          if (vCar === undefined || vCar.d_race_m <= offenderCar.d_race_m) {
            allAhead = false;
            break;
          }
        }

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
          `⏱️ GIVE BACK EXPIRED: Car #${offenderNumber} failed to give back position within 10s! +5s Penalty applied.`,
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
    _driverId: number,
    driver: Driver | undefined,
    telem: DriverTelemetry,
    now: number,
  ): void {
    if (telem.in_pit && telem.speed_mps > config.PIT_SPEED_LIMIT_MPS) {
      if (telem.pit_violation_start === 0.0) {
        telem.pit_violation_start = now;
      } else if (
        now - telem.pit_violation_start >= config.PIT_VIOLATION_GRACE_SECS &&
        now > telem.pit_penalty_cooldown
      ) {
        if (driver) {
          const speedMph = Math.round(telem.speed_mps * 2.23694);
          const limitMph = Math.round(config.PIT_SPEED_LIMIT_MPS * 2.23694);
          this.applyPenalty(
            driver,
            `Pit Lane Speeding (${speedMph} MPH > ${limitMph} MPH)`,
            config.PIT_PENALTY_SECONDS,
            now,
          );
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
    _driverId: number,
    driver: Driver | undefined,
    telem: DriverTelemetry,
    now: number,
  ): void {
    if (sequenceStartTime > 0.0 && !isGreen) {
      if (telem.speed_mps > config.JUMP_START_SPEED_THRESHOLD_MPS && !telem.has_jump_started) {
        if (driver) {
          this.applyPenalty(
            driver,
            `Jump Start (Speed > ${config.JUMP_START_SPEED_THRESHOLD_MPS} m/s before Green Flag)`,
            config.JUMP_START_PENALTY_SECONDS,
            now,
          );
        }
        telem.has_jump_started = true;
      }
    }
  }

  clearActivePenalty(): void {
    this.active_penalty = null;
    this.active_penalty_end_time = 0.0;
  }
}
