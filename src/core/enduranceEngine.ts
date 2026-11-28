import type { DbEnduranceCar } from "../db/database.js";
import type { EnduranceCarPublic, EnduranceState, Flags } from "../models/index.js";
import { config } from "./config.js";
import { canonicalCarClass, normalizeClassDisplay } from "./flagManager.js";
import { LapTimingEngine } from "./lapTiming.js";
import type { TrackManager } from "./trackManager.js";

export interface EnduranceCarState {
  car_number: number;
  team_name: string;
  car_class: string;
  color: string;
  roster: string[];
  driver_photos: string[];
  grid_position: number;
  active_driver: string | null;

  driver_last_cps: Map<string, number>;

  cumulative_prior_cps: number;
  stint_baseline_cp: number;
  pending_takeover_driver: string | null;
  pending_takeover_from: number | null;
  total_checkpoints: number;
  total_laps: number;
  current_sector: number;

  pos_x: number;
  pos_y: number;
  pos_z: number;
  track_dist: number;
  d_race_m: number;
  in_pit: boolean;

  is_out_lap: boolean;
  stint_start_time: number;

  time_diff: number;
  overall_position: number;
  class_position: number;
  gap_to_overall_leader: number;
  interval_overall: number;
  gap_to_class_leader: number;
  interval_in_class: number;
  gap_frozen: boolean;

  prev_d_race_m: number;
  last_pos_time: number;
  current_speed_mps: number;

  penalty_seconds: number;
  is_finished: boolean;
  has_blue_flag: boolean;
  give_back_active: boolean;
  give_back_target: number | null;
  give_back_remaining_seconds: number;
}

export interface ScoreboardEntryInput {
  name?: string;
  time_diff?: number;
  timeDiff?: number;
  checkpoints?: number;
  lap?: number;
  position?: { x?: number; y?: number; z?: number };
  car_number?: number;
  number?: number;
  id?: number;
  is_finished?: boolean;
}

export class EnduranceEngine {
  BUFFER_SECONDS: number;
  private hasStarted = false;
  private lastBroadcastTime = -1.0;
  cars = new Map<number, EnduranceCarState>();
  private nameToCar = new Map<string, number>();
  phase: "racing" | "final_lap" | "finished" = "racing";
  display_time = 0.0;
  active = false;
  overall_leader_number: number | null = null;
  class_fastest_laps = new Map<string, number>();
  class_fastest_lap_holders = new Map<string, string>();
  finish_order: number[] = [];
  private logger: (msg: string) => void = (msg) => console.log(msg);

  constructor(bufferSeconds = config.CEF_TIMER_BUFFER_SECS) {
    this.BUFFER_SECONDS = bufferSeconds;
  }

  setLogger(loggerFunc: (msg: string) => void): void {
    this.logger = loggerFunc;
  }

  log(msg: string): void {
    this.logger(msg);
  }

  static getClassPriority(className: string): number {
    const norm = canonicalCarClass(className);
    const priorities: Record<string, number> = {
      HYPERCAR: 1,
      "GT PRO": 2,
      GT4: 3,
      LMGT3: 4,
      LMP2: 5,
    };
    return priorities[norm] ?? 99;
  }

  static normalizeName(name: string): string {
    if (!name) {
      return "";
    }
    const stripped = name
      .trim()
      .toLowerCase()
      .replaceAll("_", " ")
      .replace(/\[.*?\]/g, "")
      .trim();
    return stripped.split(/\s+/).filter(Boolean).join(" ");
  }

  loadCars(carsList: DbEnduranceCar[]): void {
    const prevCars = new Map(this.cars);
    this.cars.clear();
    this.nameToCar.clear();

    for (const c of carsList) {
      const cNum = Math.trunc(c.car_number);
      const team = c.team_name || `Team #${cNum}`;
      const cClass = normalizeClassDisplay(c.car_class || "Hypercar");
      const color = c.color || "#E10600";
      const gridPos = Math.trunc(c.grid_position || 0);
      const rawPairs: Array<[string, string]> = [
        [c.driver_1 || "", c.driver_1_photo || ""],
        [c.driver_2 || "", c.driver_2_photo || ""],
        [c.driver_3 || "", c.driver_3_photo || ""],
      ];
      const roster = rawPairs.filter(([d]) => d.trim().length > 0).map(([d]) => d.trim());
      const driverPhotos = rawPairs.filter(([d]) => d.trim().length > 0).map(([, p]) => p);

      const prevState = prevCars.get(cNum);
      const carState: EnduranceCarState = {
        car_number: cNum,
        team_name: team,
        car_class: cClass,
        color,
        roster,
        driver_photos: driverPhotos,
        grid_position: gridPos,
        active_driver: roster[0] ?? null,
        driver_last_cps: new Map<string, number>(),
        cumulative_prior_cps: 0,
        stint_baseline_cp: 0,
        pending_takeover_driver: null,
        pending_takeover_from: null,
        total_checkpoints: 0,
        total_laps: 0,
        current_sector: 1,
        pos_x: 0.0,
        pos_y: 0.0,
        pos_z: 0.0,
        track_dist: 0.0,
        d_race_m: 0.0,
        in_pit: false,
        is_out_lap: true,
        stint_start_time: 0.0,
        time_diff: 0.0,
        overall_position: 1,
        class_position: 1,
        gap_to_overall_leader: 0.0,
        interval_overall: 0.0,
        gap_to_class_leader: 0.0,
        interval_in_class: 0.0,
        gap_frozen: false,
        prev_d_race_m: 0.0,
        last_pos_time: 0.0,
        current_speed_mps: 0.0,
        penalty_seconds: 0,
        is_finished: false,
        has_blue_flag: false,
        give_back_active: false,
        give_back_target: null,
        give_back_remaining_seconds: 0.0,
      };

      if (prevState) {
        carState.penalty_seconds = prevState.penalty_seconds;
        carState.total_laps = prevState.total_laps;
        carState.total_checkpoints = prevState.total_checkpoints;
        carState.d_race_m = prevState.d_race_m;
        carState.current_sector = prevState.current_sector;
        carState.in_pit = prevState.in_pit;
        carState.is_out_lap = prevState.is_out_lap;
        carState.is_finished = prevState.is_finished;
        carState.has_blue_flag = prevState.has_blue_flag;
        carState.give_back_active = prevState.give_back_active;
        carState.give_back_target = prevState.give_back_target;
        carState.give_back_remaining_seconds = prevState.give_back_remaining_seconds;
        if (prevState.active_driver && roster.includes(prevState.active_driver)) {
          carState.active_driver = prevState.active_driver;
        }
      }

      this.cars.set(cNum, carState);

      for (const driverName of roster) {
        const norm = EnduranceEngine.normalizeName(driverName);
        if (norm) {
          this.nameToCar.set(norm, cNum);
        }
        this.nameToCar.set(driverName.toLowerCase().trim(), cNum);
        const parts = norm.split(" ").filter(Boolean);
        const lastPart = parts[parts.length - 1];
        if (lastPart) {
          this.nameToCar.set(lastPart, cNum);
        }
      }
    }

    this.log(
      `ENDURANCE: Loaded ${this.cars.size} cars with ${this.nameToCar.size} registered driver aliases.`,
    );
    if (this.cars.size > 0) {
      this.updateStandingsAndGaps();
    }
  }

  getCarByDriver(driverName: string): EnduranceCarState | null {
    const carNum = this.matchCarByDriverName(driverName);
    if (carNum !== null) {
      return this.cars.get(carNum) ?? null;
    }
    return null;
  }

  matchCarByDriverName(name: string): number | null {
    if (!name) {
      return null;
    }
    const lower = name.toLowerCase().trim();
    const exact = this.nameToCar.get(lower);
    if (exact !== undefined) {
      return exact;
    }
    const norm = EnduranceEngine.normalizeName(name);
    const byNorm = this.nameToCar.get(norm);
    if (byNorm !== undefined) {
      return byNorm;
    }
    const normParts = norm.split(" ").filter(Boolean);
    const normLast = normParts[normParts.length - 1];
    for (const c of this.cars.values()) {
      for (const driver of c.roster) {
        const dNorm = EnduranceEngine.normalizeName(driver);
        if (dNorm === norm) {
          return c.car_number;
        }
        const parts = dNorm.split(" ").filter(Boolean);
        const dLast = parts[parts.length - 1];
        if (dLast && normLast && dLast === normLast) {
          return c.car_number;
        }
      }
    }
    return null;
  }

  processTimer(cefSeconds: number): [number, string, string | null] {
    this.active = true;
    let transition: string | null = null;

    this.display_time = Math.max(0.0, cefSeconds - this.BUFFER_SECONDS);

    if (this.display_time > 0.0) {
      this.hasStarted = true;
    }

    if (this.hasStarted && this.phase === "racing" && this.display_time <= 0.0) {
      this.phase = "final_lap";
      transition = "final_lap_started";
      this.log(
        "🏁 WEC ENDURANCE: Official duration reached (00:00:00)! Entering FINAL LAP.",
      );
    }

    return [this.display_time, this.phase, transition];
  }

  processScoreboardEntries(
    scoreboard: ScoreboardEntryInput[],
    setTime: number | null,
    trackManager: TrackManager,
    flagsObj: Flags,
    now?: number,
    lapTiming?: LapTimingEngine,
  ): boolean {
    let shouldBroadcast = false;
    const ts = now ?? Date.now() / 1000;
    const timingEngine = lapTiming ?? new LapTimingEngine();

    if (setTime !== null && (setTime > 0.0 || (this.hasStarted && setTime === 0.0))) {
      const [dispTime, , trans] = this.processTimer(setTime);
      if (trans === "final_lap_started") {
        shouldBroadcast = true;
      }
      if (Math.abs(dispTime - this.lastBroadcastTime) >= 1.0) {
        this.lastBroadcastTime = dispTime;
        shouldBroadcast = true;
      }
    }

    const track = trackManager.getTrackDef();
    const trackLen = track ? track.total_length_m : 0.0;

    for (const entry of scoreboard) {
      const name = entry.name ?? "";
      const timeDiff = Number(entry.time_diff ?? entry.timeDiff ?? 0.0) || 0.0;
      const checkpoints = Math.trunc(Number(entry.checkpoints ?? 0) || 0);
      const pos = entry.position ?? {};
      const px = Number(pos.x ?? 0.0) || 0.0;
      const py = Number(pos.y ?? 0.0) || 0.0;
      const pz = Number(pos.z ?? 0.0) || 0.0;

      const carNum = this.matchCarByDriverName(name);
      if (carNum === null) {
        continue;
      }
      const car = this.cars.get(carNum);
      if (!car) {
        continue;
      }

      const lastCp = car.driver_last_cps.get(name) ?? 0;

      const isPendingTakeoverTick =
        car.pending_takeover_driver !== null &&
        EnduranceEngine.normalizeName(car.pending_takeover_driver) ===
          EnduranceEngine.normalizeName(name);

      if (isPendingTakeoverTick) {
        const pendingFrom = car.pending_takeover_from;
        car.pending_takeover_driver = null;
        car.pending_takeover_from = null;

        const prevDriver = car.active_driver;
        car.active_driver = name;
        car.is_out_lap = true;
        car.stint_start_time = ts;
        timingEngine.anchor(car.car_number, ts);

        car.cumulative_prior_cps = car.total_checkpoints;

        if (
          pendingFrom === null ||
          checkpoints <= 0 ||
          (checkpoints > 0 && checkpoints < pendingFrom)
        ) {
          const rem = car.total_checkpoints % 4;
          if (rem === 1 || rem === 2) {
            car.cumulative_prior_cps = car.total_checkpoints - rem;
          }
          car.stint_baseline_cp = 0;
        } else {
          car.stint_baseline_cp = pendingFrom;
        }

        car.driver_last_cps.set(name, checkpoints);

        if (
          EnduranceEngine.normalizeName(prevDriver ?? "") !==
          EnduranceEngine.normalizeName(name)
        ) {
          this.log(
            `🔄 DRIVER SWAP: Car #${car.car_number} (${car.team_name} [${car.car_class}]) — ${prevDriver} ➔ ${name} (Car Lap ${car.total_laps}, Total CPs ${car.total_checkpoints})`,
          );
        }
        shouldBroadcast = true;
      }

      const isDifferentDriver =
        car.active_driver !== null &&
        EnduranceEngine.normalizeName(car.active_driver) !==
          EnduranceEngine.normalizeName(name);

      if (isDifferentDriver) {
        const isNewDriver = !car.driver_last_cps.has(name);
        const isClientReset = checkpoints > 0 && checkpoints < lastCp;
        const hasProgress = checkpoints > lastCp || isClientReset;

        if (isNewDriver || hasProgress) {
          const prevDriver = car.active_driver;
          car.active_driver = name;
          car.is_out_lap = true;
          car.stint_start_time = ts;
          car.pending_takeover_driver = null;
          car.pending_takeover_from = null;
          timingEngine.anchor(car.car_number, ts);

          car.cumulative_prior_cps = car.total_checkpoints;

          if (isNewDriver || isClientReset || checkpoints <= 0) {
            const rem = car.total_checkpoints % 4;
            if (rem === 1 || rem === 2) {
              car.cumulative_prior_cps = car.total_checkpoints - rem;
            }
            car.stint_baseline_cp = 0;
          } else {
            car.stint_baseline_cp = lastCp;
          }

          car.driver_last_cps.set(name, checkpoints);

          this.log(
            `🔄 DRIVER SWAP: Car #${car.car_number} (${car.team_name} [${car.car_class}]) — ${prevDriver} ➔ ${name} (Car Lap ${car.total_laps}, Total CPs ${car.total_checkpoints})`,
          );
          shouldBroadcast = true;
        } else {
          continue;
        }
      }

      car.pos_x = px;
      car.pos_y = py;
      car.pos_z = pz;
      car.time_diff = timeDiff;

      if (track) {
        const [trackDist] = trackManager.projectToCenterline(px, py);
        car.track_dist = trackDist;
        if (track.pit_lane.length > 0) {
          car.in_pit = trackManager.isInPit(px, py);
        }
      }

      if (car.is_finished) {
        continue;
      }

      if (car.active_driver === null) {
        car.active_driver = name;
        car.stint_start_time = ts;
        timingEngine.anchor(car.car_number, ts);
        car.stint_baseline_cp = 0;
        car.driver_last_cps.set(name, checkpoints);
      }

      const cpInStint = Math.max(0, checkpoints - car.stint_baseline_cp);
      const newTotalCps = car.cumulative_prior_cps + cpInStint;

      if (newTotalCps > car.total_checkpoints) {
        car.total_checkpoints = newTotalCps;
        car.driver_last_cps.set(name, checkpoints);

        const newLap = Math.floor(car.total_checkpoints / 4) + 1;
        const rem = car.total_checkpoints % 4;
        car.current_sector = rem === 0 || rem === 1 ? 1 : rem === 2 ? 2 : 3;

        if (newLap > car.total_laps) {
          const isInitialStart = car.total_checkpoints < 4 && car.total_laps === 0;
          car.total_laps = newLap;
          shouldBroadcast = true;

          if (!isInitialStart) {
            const lapTime = timingEngine.recordCrossing(
              car.car_number,
              ts,
              `#${car.car_number} ${car.active_driver}`,
            );
            if (lapTime !== null) {
              const cBest = this.class_fastest_laps.get(car.car_class);
              if (cBest === undefined || lapTime < cBest) {
                this.class_fastest_laps.set(car.car_class, lapTime);
                this.class_fastest_lap_holders.set(
                  car.car_class,
                  `#${car.car_number} ${car.active_driver}`,
                );
                this.log(
                  `⚡ FASTEST LAP [${car.car_class}]: #${car.car_number} ${car.active_driver} - ${lapTime.toFixed(3)}s`,
                );
              }
            }

            car.is_out_lap = false;

            if (this.phase === "final_lap" && !flagsObj.checkered_flag) {
              if (this.overall_leader_number === car.car_number) {
                flagsObj.checkered_flag = true;
                this.phase = "finished";
                car.is_finished = true;
                if (!this.finish_order.includes(car.car_number)) {
                  this.finish_order.push(car.car_number);
                }
                this.log(
                  `🏁 CHECKERED FLAG! Overall Winner: Car #${car.car_number} (${car.team_name} [${car.car_class}]) with Driver ${car.active_driver}!`,
                );
                shouldBroadcast = true;
              }
            } else if (flagsObj.checkered_flag || this.phase === "finished") {
              if (this.phase !== "finished") {
                this.phase = "finished";
              }
              if (!car.is_finished) {
                car.is_finished = true;
                if (!this.finish_order.includes(car.car_number)) {
                  this.finish_order.push(car.car_number);
                }
                this.log(`Car #${car.car_number} (${car.team_name}) FINISHED race.`);
                shouldBroadcast = true;
              }
            }
          } else {
            timingEngine.anchor(car.car_number, ts);
          }
        }
      }

      car.d_race_m = Math.floor(car.total_checkpoints / 4) * trackLen + car.track_dist;

      if (car.last_pos_time > 0.0 && ts > car.last_pos_time) {
        const dt = ts - car.last_pos_time;
        if (dt >= 0.2) {
          let dd = car.d_race_m - car.prev_d_race_m;
          if (dd < 0 && trackLen > 0 && dd + trackLen >= 0) {
            dd += trackLen;
          }
          if (dd > 0.2) {
            let instSpeed = dd / dt;
            if (instSpeed > 100.0) {
              instSpeed = 100.0;
            }
            if (car.current_speed_mps <= 0.1) {
              car.current_speed_mps = Math.max(10.0, instSpeed);
            } else {
              car.current_speed_mps = 0.3 * instSpeed + 0.7 * car.current_speed_mps;
            }
            car.prev_d_race_m = car.d_race_m;
            car.last_pos_time = ts;
          } else if (dt >= 1.5) {
            car.current_speed_mps = Math.max(0.0, car.current_speed_mps * 0.5);
            car.prev_d_race_m = car.d_race_m;
            car.last_pos_time = ts;
          }
        }
      } else {
        car.prev_d_race_m = car.d_race_m;
        car.last_pos_time = ts;
      }
    }

    if (this.cars.size > 0) {
      this.updateStandingsAndGaps(trackManager);
    }

    return shouldBroadcast;
  }

  updateStandingsAndGaps(trackManager?: TrackManager): void {
    const finishPos = new Map<number, number>();
    this.finish_order.forEach((num, idx) => finishPos.set(num, idx));

    const getFinishIdx = (c: EnduranceCarState): number => {
      if (c.is_finished) {
        const idx = finishPos.get(c.car_number);
        if (idx !== undefined) {
          return idx;
        }
      }
      return 999999;
    };

    const track = trackManager?.getTrackDef() ?? null;
    const hasCenterline = Boolean(
      track && track.centerline.length > 0 && track.total_length_m > 0,
    );

    const overallRanked = Array.from(this.cars.values()).sort((c1, c2) => {
      if (c1.total_checkpoints !== c2.total_checkpoints) {
        return c1.total_checkpoints > c2.total_checkpoints ? -1 : 1;
      }

      const f1 = getFinishIdx(c1);
      const f2 = getFinishIdx(c2);
      if (f1 !== f2) {
        return f1 < f2 ? -1 : 1;
      }

      const HYSTERESIS_METERS = 1.2;
      const p1 = c1.overall_position;
      const p2 = c2.overall_position;
      if (
        p1 > 0 &&
        p2 > 0 &&
        p1 !== p2 &&
        hasCenterline &&
        (c1.d_race_m > 0 || c2.d_race_m > 0)
      ) {
        if (p1 < p2) {
          return c2.d_race_m > c1.d_race_m + HYSTERESIS_METERS ? 1 : -1;
        }
        return c1.d_race_m > c2.d_race_m + HYSTERESIS_METERS ? -1 : 1;
      }

      if (Math.abs(c1.d_race_m - c2.d_race_m) > 0.01) {
        return c1.d_race_m > c2.d_race_m ? -1 : 1;
      }

      if (c1.time_diff !== c2.time_diff) {
        return c1.time_diff < c2.time_diff ? -1 : 1;
      }

      const g1 = c1.grid_position > 0 ? c1.grid_position : 9999;
      const g2 = c2.grid_position > 0 ? c2.grid_position : 9999;
      if (g1 !== g2) {
        return g1 < g2 ? -1 : 1;
      }

      return c1.car_number - c2.car_number;
    });

    const speeds = overallRanked
      .filter((c) => c.current_speed_mps > 0 && !c.is_finished)
      .map((c) => c.current_speed_mps)
      .sort((a, b) => a - b);
    const packSpeed = speeds.length > 0 ? speeds[Math.floor(speeds.length / 2)]! : 10.0;

    if (overallRanked.length > 0) {
      const leaderCar = overallRanked[0]!;
      this.overall_leader_number = leaderCar.car_number;
      const leaderD = leaderCar.d_race_m;
      const leaderTimeDiff = leaderCar.time_diff;

      let prevCar = leaderCar;
      let prevCarTime = leaderTimeDiff;

      overallRanked.forEach((c, idx) => {
        c.overall_position = idx + 1;
        if (idx === 0) {
          c.gap_to_overall_leader = 0.0;
          c.interval_overall = 0.0;
        } else if (!c.in_pit) {
          if (hasCenterline) {
            const distGapLeader = Math.max(0.0, leaderD - c.d_race_m);
            const vEffLeader = Math.max(
              c.current_speed_mps,
              leaderCar.current_speed_mps,
              packSpeed,
              10.0,
            );
            c.gap_to_overall_leader = Math.round((distGapLeader / vEffLeader) * 1000) / 1000;

            const distGapPrev = Math.max(0.0, prevCar.d_race_m - c.d_race_m);
            const vEffPrev = Math.max(
              c.current_speed_mps,
              prevCar.current_speed_mps,
              packSpeed,
              10.0,
            );
            c.interval_overall = Math.round((distGapPrev / vEffPrev) * 1000) / 1000;
          } else {
            c.gap_to_overall_leader = Math.max(0.0, c.time_diff - leaderTimeDiff);
            c.interval_overall = Math.max(0.0, c.time_diff - prevCarTime);
          }
        }
        c.gap_frozen = c.in_pit;
        prevCar = c;
        prevCarTime = c.time_diff;
      });
    }

    const classesMap = new Map<string, EnduranceCarState[]>();
    for (const c of overallRanked) {
      let list = classesMap.get(c.car_class);
      if (!list) {
        list = [];
        classesMap.set(c.car_class, list);
      }
      list.push(c);
    }

    for (const classCars of classesMap.values()) {
      const classLeader = classCars[0]!;
      const classLeaderD = classLeader.d_race_m;
      const classLeaderTime = classLeader.time_diff;

      let prevClassCar = classLeader;
      let prevClassCarTime = classLeaderTime;

      classCars.forEach((c, cIdx) => {
        c.class_position = cIdx + 1;
        if (cIdx === 0) {
          c.gap_to_class_leader = 0.0;
          c.interval_in_class = 0.0;
        } else if (!c.in_pit) {
          if (hasCenterline) {
            const distToClassLeader = Math.max(0.0, classLeaderD - c.d_race_m);
            const vEffClassLeader = Math.max(
              c.current_speed_mps,
              classLeader.current_speed_mps,
              packSpeed,
              10.0,
            );
            c.gap_to_class_leader =
              Math.round((distToClassLeader / vEffClassLeader) * 1000) / 1000;

            const distToPrev = Math.max(0.0, prevClassCar.d_race_m - c.d_race_m);
            const vEffPrev = Math.max(
              c.current_speed_mps,
              prevClassCar.current_speed_mps,
              packSpeed,
              10.0,
            );
            c.interval_in_class = Math.round((distToPrev / vEffPrev) * 1000) / 1000;
          } else {
            c.gap_to_class_leader = Math.max(0.0, c.time_diff - classLeaderTime);
            c.interval_in_class = Math.max(0.0, c.time_diff - prevClassCarTime);
          }
        }
        prevClassCar = c;
        prevClassCarTime = c.time_diff;
      });
    }
  }

  buildPublicState(
    teamLogos?: Record<string, string>,
    now?: number,
    lapTiming?: LapTimingEngine,
  ): EnduranceState {
    const carsPublic: EnduranceCarPublic[] = [];
    const sortedCars = Array.from(this.cars.values()).sort((a, b) => {
      if (a.overall_position !== b.overall_position) {
        return a.overall_position - b.overall_position;
      }
      const ga = a.grid_position > 0 ? a.grid_position : 9999;
      const gb = b.grid_position > 0 ? b.grid_position : 9999;
      if (ga !== gb) {
        return ga - gb;
      }
      return a.car_number - b.car_number;
    });

    const classesSet = new Set<string>();
    const classLeaders: Record<string, number> = {};
    const ts = now ?? Date.now() / 1000;

    for (const c of sortedCars) {
      classesSet.add(c.car_class);
      if (c.class_position === 1 && classLeaders[c.car_class] === undefined) {
        classLeaders[c.car_class] = c.car_number;
      }

      let curLapTime = 0.0;
      let lastLapTime: number | null = null;
      let bestLap: number | null = null;
      if (lapTiming) {
        const t = lapTiming.getTiming(c.car_number);
        if (t) {
          lastLapTime = t.last_lap_time || null;
          bestLap = Number.isFinite(t.best_lap) ? t.best_lap : null;
          if (t.lap_start_time > 0 && !c.is_finished) {
            curLapTime = Math.round(Math.max(0.0, ts - t.lap_start_time) * 1000) / 1000;
          }
        }
      }

      let logoUrl = "";
      if (teamLogos && c.team_name) {
        const cleanName = c.team_name
          .replace(/\[.*?\]|\(.*?\)|<.*?>|\{.*?\}/g, "")
          .trim()
          .toLowerCase();
        const normName = cleanName.split(/\s+/).filter(Boolean).join(" ");
        logoUrl = teamLogos[normName] ?? "";
      }

      carsPublic.push({
        car_number: c.car_number,
        grid_position: c.grid_position,
        team_name: c.team_name,
        logo_url: logoUrl,
        car_class: c.car_class,
        color: c.color,
        drivers: [...c.roster],
        driver_photos: [...c.driver_photos],
        active_driver: c.active_driver ?? c.roster[0] ?? `Car #${c.car_number}`,
        total_laps: c.total_laps,
        total_checkpoints: c.total_checkpoints,
        current_sector: c.current_sector,
        d_race_m: c.d_race_m,
        pos_x: Math.round(c.pos_x * 100) / 100,
        pos_y: Math.round(c.pos_y * 100) / 100,
        in_pit: c.in_pit,
        is_out_lap: c.is_out_lap,
        time_diff: c.time_diff,
        gap_to_overall_leader: c.gap_to_overall_leader,
        interval_overall: c.interval_overall,
        gap_to_class_leader: c.gap_to_class_leader,
        interval_in_class: c.interval_in_class,
        gap_frozen: c.gap_frozen,
        overall_position: c.overall_position,
        class_position: c.class_position,
        best_lap: bestLap,
        last_lap_time: lastLapTime,
        current_lap_time: curLapTime,
        is_finished: c.is_finished,
        penalty_seconds: c.penalty_seconds,
        has_blue_flag: c.has_blue_flag,
        give_back_active: c.give_back_active,
        give_back_target: c.give_back_target,
        give_back_remaining_seconds: c.give_back_remaining_seconds,
      });
    }

    const sortedClasses = Array.from(classesSet).sort((a, b) => {
      const pa = EnduranceEngine.getClassPriority(a);
      const pb = EnduranceEngine.getClassPriority(b);
      if (pa !== pb) return pa - pb;
      return a.localeCompare(b);
    });

    return {
      phase: this.phase,
      display_time: this.display_time,
      buffer_seconds: this.BUFFER_SECONDS,
      cars: carsPublic,
      classes: sortedClasses,
      class_leaders: classLeaders,
      class_fastest_laps: Object.fromEntries(this.class_fastest_laps.entries()),
      class_fastest_lap_holders: Object.fromEntries(this.class_fastest_lap_holders.entries()),
      overall_leader_car: this.overall_leader_number,
    };
  }

  manualDriverSwap(
    carNumber: number,
    driverName: string,
    lapTiming?: LapTimingEngine,
    now?: number,
  ): boolean {
    const car = this.cars.get(carNumber);
    if (!car) {
      return false;
    }

    if (!car.roster.includes(driverName)) {
      car.roster.push(driverName);
      this.nameToCar.set(driverName.toLowerCase().trim(), carNumber);
      this.nameToCar.set(EnduranceEngine.normalizeName(driverName), carNumber);
    }

    const prev = car.active_driver;
    car.active_driver = driverName;
    car.is_out_lap = true;
    const ts = now ?? Date.now() / 1000;
    car.stint_start_time = ts;
    if (lapTiming) {
      lapTiming.anchor(carNumber, ts);
    }
    car.pending_takeover_driver = driverName;
    car.pending_takeover_from = car.driver_last_cps.get(driverName) ?? null;
    car.cumulative_prior_cps = car.total_checkpoints;
    car.stint_baseline_cp = car.driver_last_cps.get(driverName) ?? 0;
    this.log(
      `MANUAL DRIVER SWAP: Car #${carNumber} (${car.team_name}) - ${prev} ➔ ${driverName} (Car Lap ${car.total_laps}, Total CPs ${car.total_checkpoints})`,
    );
    return true;
  }

  prepareSessionStart(): void {
    this.active = true;
    this.phase = "racing";
    this.hasStarted = false;
    this.display_time = 0.0;
    this.lastBroadcastTime = -1.0;
  }

  reset(): void {
    this.phase = "racing";
    this.display_time = 0.0;
    this.active = false;
    this.hasStarted = false;
    this.lastBroadcastTime = -1.0;
    this.overall_leader_number = null;
    this.class_fastest_laps.clear();
    this.class_fastest_lap_holders.clear();
    this.finish_order = [];
    for (const car of this.cars.values()) {
      car.active_driver = car.roster[0] ?? null;
      car.driver_last_cps.clear();
      car.cumulative_prior_cps = 0;
      car.stint_baseline_cp = 0;
      car.pending_takeover_driver = null;
      car.pending_takeover_from = null;
      car.total_checkpoints = 0;
      car.total_laps = 0;
      car.current_sector = 1;
      car.pos_x = 0.0;
      car.pos_y = 0.0;
      car.pos_z = 0.0;
      car.track_dist = 0.0;
      car.d_race_m = 0.0;
      car.in_pit = false;
      car.is_out_lap = true;
      car.stint_start_time = 0.0;
      car.time_diff = 0.0;
      car.overall_position = 1;
      car.class_position = 1;
      car.gap_to_overall_leader = 0.0;
      car.interval_overall = 0.0;
      car.gap_to_class_leader = 0.0;
      car.interval_in_class = 0.0;
      car.gap_frozen = false;
      car.prev_d_race_m = 0.0;
      car.last_pos_time = 0.0;
      car.current_speed_mps = 0.0;
      car.penalty_seconds = 0;
      car.is_finished = false;
      car.has_blue_flag = false;
      car.give_back_active = false;
      car.give_back_target = null;
      car.give_back_remaining_seconds = 0.0;
    }
    this.log("ENDURANCE: Session reset.");
    if (this.cars.size > 0) {
      this.updateStandingsAndGaps();
    }
  }
}
