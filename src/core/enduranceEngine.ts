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

const CLASS_PRIORITY: Record<string, number> = {
  HYPERCAR: 1,
  "GT PRO": 2,
  GT4: 3,
  LMGT3: 4,
  LMP2: 5,
};

const HYSTERESIS_METERS = 1.2;

function createFreshCarState(
  car_number: number,
  team_name: string,
  car_class: string,
  color: string,
  roster: string[],
  driver_photos: string[],
  grid_position: number,
): EnduranceCarState {
  return {
    car_number,
    team_name,
    car_class,
    color,
    roster,
    driver_photos,
    grid_position,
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
}

export class EnduranceEngine {
  BUFFER_SECONDS: number;
  private hasStarted = false;
  private lastBroadcastTime = -1.0;
  cars = new Map<number, EnduranceCarState>();
  private nameToCar = new Map<string, number>();
  private lastNameToCars = new Map<string, Set<number>>();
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
    return CLASS_PRIORITY[canonicalCarClass(className)] ?? 99;
  }

  static normalizeName(name: string): string {
    if (!name) return "";
    return name
      .trim()
      .toLowerCase()
      .replaceAll("_", " ")
      .replace(/\[.*?\]/g, "")
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .join(" ");
  }

  private indexDriverAlias(driverName: string, carNumber: number): void {
    const lower = driverName.toLowerCase().trim();
    if (lower) this.nameToCar.set(lower, carNumber);
    const norm = EnduranceEngine.normalizeName(driverName);
    if (!norm) return;
    this.nameToCar.set(norm, carNumber);
    const parts = norm.split(" ");
    const lastPart = parts[parts.length - 1];
    if (lastPart) {
      let set = this.lastNameToCars.get(lastPart);
      if (!set) {
        set = new Set<number>();
        this.lastNameToCars.set(lastPart, set);
      }
      set.add(carNumber);
    }
  }

  loadCars(carsList: DbEnduranceCar[]): void {
    const prevCars = new Map(this.cars);
    this.cars.clear();
    this.nameToCar.clear();
    this.lastNameToCars.clear();

    for (const c of carsList) {
      const cNum = Math.trunc(c.car_number);
      const rawPairs: Array<[string, string]> = [
        [c.driver_1 || "", c.driver_1_photo || ""],
        [c.driver_2 || "", c.driver_2_photo || ""],
        [c.driver_3 || "", c.driver_3_photo || ""],
      ].filter(([d]) => d.trim().length > 0) as Array<[string, string]>;
      const roster = rawPairs.map(([d]) => d.trim());
      const driverPhotos = rawPairs.map(([, p]) => p);

      const prevState = prevCars.get(cNum);
      const carState = prevState
        ? {
            ...prevState,
            team_name: c.team_name || `Team #${cNum}`,
            car_class: normalizeClassDisplay(c.car_class || "Hypercar"),
            color: c.color || "#E10600",
            roster,
            driver_photos: driverPhotos,
            grid_position: Math.trunc(c.grid_position || 0),
            active_driver:
              prevState.active_driver && roster.includes(prevState.active_driver)
                ? prevState.active_driver
                : (roster[0] ?? null),
          }
        : createFreshCarState(
            cNum,
            c.team_name || `Team #${cNum}`,
            normalizeClassDisplay(c.car_class || "Hypercar"),
            c.color || "#E10600",
            roster,
            driverPhotos,
            Math.trunc(c.grid_position || 0),
          );

      this.cars.set(cNum, carState);
      for (const driverName of roster) {
        this.indexDriverAlias(driverName, cNum);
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
    return carNum !== null ? (this.cars.get(carNum) ?? null) : null;
  }

  matchCarByDriverName(name: string): number | null {
    if (!name) return null;
    const lower = name.toLowerCase().trim();
    const exact = this.nameToCar.get(lower);
    if (exact !== undefined) return exact;

    const norm = EnduranceEngine.normalizeName(name);
    if (!norm) return null;
    const byNorm = this.nameToCar.get(norm);
    if (byNorm !== undefined) return byNorm;

    const normParts = norm.split(" ");
    const normLast = normParts[normParts.length - 1];
    if (normLast) {
      const candidates = this.lastNameToCars.get(normLast);
      if (candidates && candidates.size === 1) {
        return candidates.values().next().value ?? null;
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
      this.log("🏁 WEC ENDURANCE: Official duration reached (00:00:00)! Entering FINAL LAP.");
    }

    return [this.display_time, this.phase, transition];
  }

  private applyDriverSwap(
    car: EnduranceCarState,
    name: string,
    normKey: string,
    checkpoints: number,
    baselineCandidate: number | null,
    resetToZeroBaseline: boolean,
    ts: number,
    timingEngine: LapTimingEngine,
  ): void {
    const prevDriver = car.active_driver;
    car.active_driver = name;
    car.is_out_lap = true;
    car.stint_start_time = ts;
    car.pending_takeover_driver = null;
    car.pending_takeover_from = null;
    timingEngine.anchor(car.car_number, ts);

    car.cumulative_prior_cps = car.total_checkpoints;
    if (resetToZeroBaseline || baselineCandidate === null || checkpoints <= 0) {
      const rem = car.total_checkpoints % 4;
      if (rem === 1 || rem === 2) {
        car.cumulative_prior_cps = car.total_checkpoints - rem;
      }
      car.stint_baseline_cp = 0;
    } else {
      car.stint_baseline_cp = baselineCandidate;
    }

    car.driver_last_cps.set(normKey, checkpoints);

    if (EnduranceEngine.normalizeName(prevDriver ?? "") !== normKey) {
      this.log(
        `🔄 DRIVER SWAP: Car #${car.car_number} (${car.team_name} [${car.car_class}]) — ${prevDriver} ➔ ${name} (Car Lap ${car.total_laps}, Total CPs ${car.total_checkpoints})`,
      );
    }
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
      if (trans === "final_lap_started") shouldBroadcast = true;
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
      if (carNum === null) continue;
      const car = this.cars.get(carNum);
      if (!car) continue;

      const normKey = EnduranceEngine.normalizeName(name);
      const lastCp = car.driver_last_cps.get(normKey) ?? 0;

      const isPendingTakeoverTick =
        car.pending_takeover_driver !== null &&
        EnduranceEngine.normalizeName(car.pending_takeover_driver) === normKey;

      if (isPendingTakeoverTick) {
        const pendingFrom = car.pending_takeover_from;
        const resetZero =
          pendingFrom === null || checkpoints <= 0 || (checkpoints > 0 && checkpoints < pendingFrom);
        this.applyDriverSwap(car, name, normKey, checkpoints, pendingFrom, resetZero, ts, timingEngine);
        shouldBroadcast = true;
      }

      const isDifferentDriver =
        car.active_driver !== null && EnduranceEngine.normalizeName(car.active_driver) !== normKey;

      if (isDifferentDriver) {
        const isNewDriver = !car.driver_last_cps.has(normKey);
        const isClientReset = checkpoints > 0 && checkpoints < lastCp;
        if (isNewDriver || checkpoints > lastCp || isClientReset) {
          this.applyDriverSwap(
            car,
            name,
            normKey,
            checkpoints,
            lastCp,
            isNewDriver || isClientReset,
            ts,
            timingEngine,
          );
          shouldBroadcast = true;
        } else {
          continue;
        }
      }

      car.time_diff = timeDiff;
      if (px !== 0 || py !== 0) {
        car.pos_x = px;
        car.pos_y = py;
        car.pos_z = pz;
        if (track) {
          const [trackDist] = trackManager.projectToCenterline(px, py);
          car.track_dist = trackDist;
          if (track.pit_lane.length > 0) {
            car.in_pit = trackManager.isInPit(px, py);
          }
        }
      }

      if (car.is_finished) continue;

      if (car.active_driver === null) {
        car.active_driver = name;
        car.stint_start_time = ts;
        timingEngine.anchor(car.car_number, ts);
        car.stint_baseline_cp = 0;
        car.driver_last_cps.set(normKey, checkpoints);
      }

      const newTotalCps = car.cumulative_prior_cps + Math.max(0, checkpoints - car.stint_baseline_cp);
      if (newTotalCps > car.total_checkpoints) {
        car.total_checkpoints = newTotalCps;
        car.driver_last_cps.set(normKey, checkpoints);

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
              this.phase = "finished";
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
            const instSpeed = Math.min(100.0, dd / dt);
            car.current_speed_mps =
              car.current_speed_mps <= 0.1
                ? Math.max(10.0, instSpeed)
                : 0.3 * instSpeed + 0.7 * car.current_speed_mps;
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

  private computeGroupGaps(
    cars: EnduranceCarState[],
    hasCenterline: boolean,
    packSpeed: number,
    assign: (
      c: EnduranceCarState,
      pos: number,
      gapToLeader: number | null,
      interval: number | null,
    ) => void,
  ): void {
    const leader = cars[0];
    if (!leader) return;
    let prev = leader;
    cars.forEach((c, idx) => {
      if (idx === 0) {
        assign(c, 1, 0.0, 0.0);
      } else if (c.in_pit) {
        assign(c, idx + 1, null, null);
      } else if (hasCenterline) {
        const vLeader = Math.max(c.current_speed_mps, leader.current_speed_mps, packSpeed, 10.0);
        const vPrev = Math.max(c.current_speed_mps, prev.current_speed_mps, packSpeed, 10.0);
        assign(
          c,
          idx + 1,
          Math.round((Math.max(0.0, leader.d_race_m - c.d_race_m) / vLeader) * 1000) / 1000,
          Math.round((Math.max(0.0, prev.d_race_m - c.d_race_m) / vPrev) * 1000) / 1000,
        );
      } else {
        assign(
          c,
          idx + 1,
          Math.max(0.0, c.time_diff - leader.time_diff),
          Math.max(0.0, c.time_diff - prev.time_diff),
        );
      }
      prev = c;
    });
  }

  updateStandingsAndGaps(trackManager?: TrackManager): void {
    const finishPos = new Map<number, number>();
    this.finish_order.forEach((num, idx) => finishPos.set(num, idx));
    const getFinishIdx = (c: EnduranceCarState): number =>
      c.is_finished ? (finishPos.get(c.car_number) ?? 999999) : 999999;

    const track = trackManager?.getTrackDef() ?? null;
    const hasCenterline = Boolean(
      track && track.centerline.length > 0 && track.total_length_m > 0,
    );

    // Step 1: Strictly transitive total ordering.
    const overallRanked = Array.from(this.cars.values()).sort((c1, c2) => {
      if (c1.total_checkpoints !== c2.total_checkpoints) {
        return c2.total_checkpoints - c1.total_checkpoints;
      }
      const fDiff = getFinishIdx(c1) - getFinishIdx(c2);
      if (fDiff !== 0) return fDiff;
      if (Math.abs(c1.d_race_m - c2.d_race_m) > 0.01) {
        return c2.d_race_m - c1.d_race_m;
      }
      if (c1.time_diff !== c2.time_diff) return c1.time_diff - c2.time_diff;
      const g1 = c1.grid_position > 0 ? c1.grid_position : 9999;
      const g2 = c2.grid_position > 0 ? c2.grid_position : 9999;
      return g1 !== g2 ? g1 - g2 : c1.car_number - c2.car_number;
    });

    // Step 2: Deterministic post-sort hysteresis pass within equal (checkpoints, finishIdx) groups.
    if (hasCenterline && overallRanked.length > 1) {
      let swapped = true;
      while (swapped) {
        swapped = false;
        for (let i = 0; i < overallRanked.length - 1; i++) {
          const front = overallRanked[i]!;
          const back = overallRanked[i + 1]!;
          if (
            front.total_checkpoints === back.total_checkpoints &&
            getFinishIdx(front) === getFinishIdx(back) &&
            front.overall_position > 0 &&
            back.overall_position > 0 &&
            back.overall_position < front.overall_position &&
            (front.d_race_m > 0 || back.d_race_m > 0) &&
            front.d_race_m - back.d_race_m <= HYSTERESIS_METERS
          ) {
            overallRanked[i] = back;
            overallRanked[i + 1] = front;
            swapped = true;
          }
        }
      }
    }

    const speeds = overallRanked
      .filter((c) => c.current_speed_mps > 0 && !c.is_finished)
      .map((c) => c.current_speed_mps)
      .sort((a, b) => a - b);
    const packSpeed = speeds.length > 0 ? speeds[Math.floor(speeds.length / 2)]! : 10.0;

    if (overallRanked.length > 0) {
      this.overall_leader_number = overallRanked[0]!.car_number;
      this.computeGroupGaps(overallRanked, hasCenterline, packSpeed, (c, pos, gap, interval) => {
        c.overall_position = pos;
        if (gap !== null && interval !== null) {
          c.gap_to_overall_leader = gap;
          c.interval_overall = interval;
        }
        c.gap_frozen = c.in_pit;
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
      this.computeGroupGaps(classCars, hasCenterline, packSpeed, (c, pos, gap, interval) => {
        c.class_position = pos;
        if (gap !== null && interval !== null) {
          c.gap_to_class_leader = gap;
          c.interval_in_class = interval;
        }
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
      if (a.overall_position !== b.overall_position) return a.overall_position - b.overall_position;
      const ga = a.grid_position > 0 ? a.grid_position : 9999;
      const gb = b.grid_position > 0 ? b.grid_position : 9999;
      return ga !== gb ? ga - gb : a.car_number - b.car_number;
    });

    const classesSet = new Set<string>();
    const classLeaders: Record<string, number> = {};
    const ts = now ?? Date.now() / 1000;

    for (const c of sortedCars) {
      classesSet.add(c.car_class);
      if (c.class_position === 1 && classLeaders[c.car_class] === undefined) {
        classLeaders[c.car_class] = c.car_number;
      }

      const t = lapTiming?.getTiming(c.car_number);
      const lastLapTime = t?.last_lap_time || null;
      const bestLap = t && Number.isFinite(t.best_lap) ? t.best_lap : null;
      const curLapTime =
        t && t.lap_start_time > 0 && !c.is_finished
          ? Math.round(Math.max(0.0, ts - t.lap_start_time) * 1000) / 1000
          : 0.0;

      let logoUrl = "";
      if (teamLogos && c.team_name) {
        const normName = c.team_name
          .replace(/\[.*?\]|\(.*?\)|<.*?>|\{.*?\}/g, "")
          .trim()
          .toLowerCase()
          .split(/\s+/)
          .filter(Boolean)
          .join(" ");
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
      const diff = EnduranceEngine.getClassPriority(a) - EnduranceEngine.getClassPriority(b);
      return diff !== 0 ? diff : a.localeCompare(b);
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
    if (!car) return false;

    if (!car.roster.includes(driverName)) {
      car.roster.push(driverName);
      this.indexDriverAlias(driverName, carNumber);
    }

    const prev = car.active_driver;
    const normKey = EnduranceEngine.normalizeName(driverName);
    const ts = now ?? Date.now() / 1000;
    car.active_driver = driverName;
    car.is_out_lap = true;
    car.stint_start_time = ts;
    lapTiming?.anchor(carNumber, ts);
    car.pending_takeover_driver = driverName;
    car.pending_takeover_from = car.driver_last_cps.get(normKey) ?? null;
    car.cumulative_prior_cps = car.total_checkpoints;
    car.stint_baseline_cp = car.driver_last_cps.get(normKey) ?? 0;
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
    for (const [cNum, car] of this.cars.entries()) {
      this.cars.set(
        cNum,
        createFreshCarState(
          car.car_number,
          car.team_name,
          car.car_class,
          car.color,
          car.roster,
          car.driver_photos,
          car.grid_position,
        ),
      );
    }
    this.log("ENDURANCE: Session reset.");
    if (this.cars.size > 0) {
      this.updateStandingsAndGaps();
    }
  }
}
