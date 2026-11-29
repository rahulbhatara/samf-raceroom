import fs from "node:fs";
import {
  createDriver,
  DriverTelemetry,
  RaceState,
  type Driver,
  type DriverHudData,
  type DriverLapTimingPublic,
  type DriverTelemetryPublic,
  type FlagEvents,
  type Flags,
  type Penalty,
  type QualifyingState,
  type RaceDataResponse,
  type RaceSessionState,
  type SponsorPayload,
  type TelemetryInput,
  type TrackDefinition,
  type YellowAlert,
} from "../models/index.js";
import { generateBrightColor } from "../db/database.js";
import { config } from "./config.js";
import {
  EnduranceEngine,
  type EnduranceCarState,
  type ScoreboardEntryInput,
} from "./enduranceEngine.js";
import { FlagManager, getYellowSectors } from "./flagManager.js";
import { LapTimingEngine } from "./lapTiming.js";
import { PenaltyManager, type CarTrackSnapshot } from "./penaltyManager.js";
import { QualifyingEngine } from "./qualifyingEngine.js";
import { TrackManager } from "./trackManager.js";

const MAX_LOG_ENTRIES = 100;

export function nowTimestamp(): number {
  return Date.now() / 1000;
}

function formatWibDate(forFilename: boolean): string {
  const d = new Date(Date.now() + 7 * 3600 * 1000);
  const pad = (n: number): string => String(n).padStart(2, "0");
  const datePart = `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  const timePart = `${pad(d.getUTCHours())}${forFilename ? "-" : ":"}${pad(d.getUTCMinutes())}`;
  return forFilename ? `${datePart}_${timePart}` : `${datePart} ${timePart}:${pad(d.getUTCSeconds())}`;
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

export interface LapView {
  current: number;
  last: number;
  best: number | null;
  lap_count: number;
  is_fastest: boolean;
  last_recorded_at: number;
  lap_start: number;
}

export class RaceControl {
  private _sequenceStartTime = 0.0;
  drivers = new Map<number, Driver>();
  race_state: RaceState = RaceState.PRE_RACE;
  log_file = "";
  log_entries: string[] = [];

  drivers_telemetry = new Map<number, DriverTelemetry>();
  leader_lap = 0;
  grid_set = false;
  race_elapsed_secs = 0.0;
  cef_total_laps = 0;
  session_mode: "sprint" | "qualifying" | "endurance" = "sprint";

  finish_order: number[] = [];
  finish_times = new Map<number, number>();
  finish_gaps = new Map<number, number>();
  finish_intervals = new Map<number, number>();
  private lastLiveGaps = new Map<number, [number, number]>();

  private nameToNumber = new Map<string, number>();

  private logFd: number | null = null;
  private logFdPath: string | null = null;
  log_version = 0;

  private classMapCache: Map<number, string> | null = null;
  private classMapSig: string | null = null;

  broadcast_focus: number | null = null;
  graphics_active = true;
  show_grid = false;
  grid_title = "STARTING GRID";
  grid_title_image = "";
  sponsors: SponsorPayload[] = [];
  team_logos: Record<string, string> = {};

  track_manager = new TrackManager();
  flag_manager = new FlagManager();
  penalty_manager = new PenaltyManager();
  lap_timing = new LapTimingEngine();
  qualifying = new QualifyingEngine();
  endurance = new EnduranceEngine();

  constructor() {
    this.flag_manager.setLogger((msg) => this.log(msg));
    this.penalty_manager.setLogger((msg) => this.log(msg));
    this.endurance.setLogger((msg) => this.log(msg));

    fs.mkdirSync("logs", { recursive: true });
    this.log_file = `logs/race_${formatWibDate(true)}.txt`;
  }

  get track_def(): TrackDefinition | null {
    return this.track_manager.getTrackDef();
  }

  get active_penalty(): Penalty | null {
    return this.penalty_manager.active_penalty;
  }

  get flags(): Flags {
    return this.flag_manager.flags;
  }

  set flags(val: Flags) {
    this.flag_manager.flags = val;
  }

  get sequence_start_time(): number {
    return this._sequenceStartTime;
  }

  set sequence_start_time(val: number) {
    this._sequenceStartTime = val;
  }

  get safety_car_end_time(): number {
    return this.flag_manager.safety_car_end_time;
  }

  set safety_car_end_time(val: number) {
    this.flag_manager.safety_car_end_time = val;
  }

  get green_flag_end_time(): number {
    return this.flag_manager.green_flag_end_time;
  }

  set green_flag_end_time(val: number) {
    this.flag_manager.green_flag_end_time = val;
  }

  get yellow_alerts(): YellowAlert[] {
    return this.flag_manager.yellow_alerts;
  }

  get is_endurance(): boolean {
    return this.session_mode === "endurance";
  }

  private normalizeTeamName(name: string): string {
    return (name || "")
      .replace(/\[.*?\]|\(.*?\)|<.*?>|\{.*?\}/g, "")
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean)
      .join(" ");
  }

  private resolveTotalLaps(allowEnduranceZero = false): number {
    if (allowEnduranceZero && this.is_endurance) return 0;
    if (this.cef_total_laps > 0) return this.cef_total_laps;
    return this.track_manager.getTrackDef()?.total_laps ?? 0;
  }

  private getFlagEvents(): FlagEvents {
    return {
      safety_car_end_time: this.safety_car_end_time,
      green_flag_end_time: this.green_flag_end_time,
      sequence_start_time: this.sequence_start_time,
    };
  }

  private resolveEnduranceCar(driverId: number, driverName?: string): EnduranceCarState | null {
    const direct = this.endurance.cars.get(driverId);
    if (direct) return direct;
    const name = driverName ?? this.drivers.get(driverId)?.name;
    return name ? this.endurance.getCarByDriver(name) : null;
  }

  setTeamLogos(logos: Record<string, string>): void {
    const mapped: Record<string, string> = {};
    for (const [k, v] of Object.entries(logos)) {
      if (v) mapped[this.normalizeTeamName(k)] = v;
    }
    this.team_logos = mapped;
  }

  setTeamLogo(name: string, logoUrl: string): void {
    if (!name) return;
    const norm = this.normalizeTeamName(name);
    if (logoUrl && logoUrl.trim()) {
      this.team_logos[norm] = logoUrl.trim();
    } else {
      delete this.team_logos[norm];
    }
  }

  removeTeamLogo(name: string): void {
    if (name) delete this.team_logos[this.normalizeTeamName(name)];
  }

  setSponsors(sponsors: SponsorPayload[]): void {
    this.sponsors = sponsors;
  }

  getTeamLogo(teamName: string): string {
    return teamName ? (this.team_logos[this.normalizeTeamName(teamName)] ?? "") : "";
  }

  // ─── Logging ────────────────────────────────────────────────────────

  private openLogHandle(): void {
    this.close();
    try {
      fs.mkdirSync("logs", { recursive: true });
      this.logFd = fs.openSync(this.log_file, "a");
    } catch {
      this.logFd = null;
    }
    this.logFdPath = this.log_file;
  }

  log(message: string): void {
    const logLine = `[${formatWibDate(false)}] ${message}`;
    this.log_entries.push(logLine);
    if (this.log_entries.length > MAX_LOG_ENTRIES) {
      this.log_entries.splice(0, this.log_entries.length - MAX_LOG_ENTRIES);
    }
    this.log_version += 1;

    if (this.logFdPath !== this.log_file) {
      this.openLogHandle();
    }
    if (this.logFd !== null) {
      try {
        fs.writeSync(this.logFd, `${logLine}\n`);
      } catch {
        this.logFd = null;
      }
    }
    console.log(logLine);
  }

  close(): void {
    if (this.logFd !== null) {
      try {
        fs.closeSync(this.logFd);
      } catch {
        // ignore close errors
      }
      this.logFd = null;
    }
  }

  clearLogEntries(): void {
    this.log_entries = [];
    this.log("LOG DISPLAY CLEARED");
  }

  // ─── Race Data ──────────────────────────────────────────────────────

  private buildPublicTelemetryList(now?: number): DriverTelemetryPublic[] {
    const ts = now ?? nowTimestamp();
    const driversTelem: DriverTelemetryPublic[] = [];
    const finishPos = new Map<number, number>();
    this.finish_order.forEach((did, idx) => finishPos.set(did, idx));

    for (const [driverId, t] of this.drivers_telemetry.entries()) {
      const driver = this.drivers.get(driverId);
      const driverName = driver ? driver.name : `Driver #${driverId}`;
      const teamName = driver ? driver.team : "";
      let penaltySecs = driver ? driver.total_penalty_seconds : 0;

      const endCar = this.is_endurance ? this.resolveEnduranceCar(driverId, driverName) : null;
      if (endCar && endCar.penalty_seconds > 0) {
        penaltySecs = Math.max(penaltySecs, endCar.penalty_seconds);
      }

      const view = this.lapView(driverId, ts);
      const finIdx = finishPos.get(driverId);

      driversTelem.push({
        driver_id: driverId,
        driver_name: driverName,
        team_color: driver ? driver.color : "#F59E0B",
        team: teamName,
        logo_url: this.getTeamLogo(teamName),
        current_lap: t.current_lap,
        d_race_m: t.d_race_m,
        speed_mps: t.speed_mps,
        in_pit: t.in_pit,
        has_blue_flag: t.has_blue_flag,
        pos_x: t.pos_x,
        pos_y: t.pos_y,
        current_sector: t.current_sector,
        time_diff: t.time_diff,
        rpm: t.last_telemetry_at > 0 ? t.rpm : null,
        gear: t.last_telemetry_at > 0 ? t.gear : null,
        penalty_seconds: penaltySecs,
        is_hazard: this.flag_manager.isHazard(driverId),
        is_finished: t.is_finished,
        finish_order_idx: t.is_finished && finIdx !== undefined ? finIdx + 1 : null,
        give_back_active: t.give_back_active,
        give_back_target_number: t.give_back_target_number,
        give_back_remaining_seconds: t.give_back_remaining_seconds,
        gap_to_leader: endCar ? endCar.gap_to_overall_leader : 0.0,
        interval: endCar ? endCar.interval_overall : 0.0,
        laps_behind_leader: 0,
        laps_behind_prev: 0,
        gap_frozen: false,
        current_lap_time: view.current,
        last_lap_time: view.last,
        best_lap: view.best,
        lap_count: view.lap_count,
        is_fastest_overall: view.is_fastest,
        last_lap_recorded_at: view.last_recorded_at,
      });
    }

    if (this.session_mode === "qualifying") {
      const rankedQ = [...driversTelem].sort((a, b) => {
        const ba = a.best_lap !== null && a.best_lap > 0 ? a.best_lap : Number.POSITIVE_INFINITY;
        const bb = b.best_lap !== null && b.best_lap > 0 ? b.best_lap : Number.POSITIVE_INFINITY;
        if (ba !== bb) return ba - bb;
        const la = Number.isFinite(ba) ? a.last_lap_recorded_at : Number.POSITIVE_INFINITY;
        const lb = Number.isFinite(bb) ? b.last_lap_recorded_at : Number.POSITIVE_INFINITY;
        return la !== lb ? la - lb : a.driver_id - b.driver_id;
      });

      const firstBest = rankedQ[0]?.best_lap;
      const poleLap = firstBest && firstBest > 0 ? firstBest : null;
      let prevLap = poleLap;

      for (const dt of rankedQ) {
        if (!dt.best_lap || dt.best_lap <= 0 || dt.best_lap === poleLap) {
          dt.gap_to_leader = 0.0;
          dt.interval = 0.0;
        } else {
          dt.gap_to_leader = round3(dt.best_lap - (poleLap ?? 0.0));
          dt.interval = round3(dt.best_lap - (prevLap ?? poleLap ?? 0.0));
        }
        if (dt.best_lap && dt.best_lap > 0) prevLap = dt.best_lap;
      }
      return rankedQ;
    }

    if (!this.is_endurance && driversTelem.length > 0) {
      const ranked = [...driversTelem].sort((a, b) => {
        if (a.current_lap !== b.current_lap) return b.current_lap - a.current_lap;
        const fa = a.is_finished ? (finishPos.get(a.driver_id) ?? 999999) : 999999;
        const fb = b.is_finished ? (finishPos.get(b.driver_id) ?? 999999) : 999999;
        if (fa !== fb) return fa - fb;
        return b.d_race_m - a.d_race_m;
      });

      const leader = ranked[0]!;
      let prev = leader;
      const speeds = ranked
        .filter((dt) => dt.speed_mps > 0 && !dt.is_finished)
        .map((dt) => dt.speed_mps)
        .sort((a, b) => a - b);
      const packSpeed = speeds.length > 0 ? speeds[Math.floor(speeds.length / 2)]! : 10.0;

      ranked.forEach((dt, idx) => {
        const finIdx = finishPos.get(dt.driver_id);
        if (finIdx !== undefined) dt.finish_order_idx = finIdx + 1;

        if (idx === 0) {
          dt.gap_to_leader = 0.0;
          dt.interval = 0.0;
          dt.laps_behind_leader = 0;
          dt.laps_behind_prev = 0;
          dt.gap_frozen = false;
        } else {
          dt.laps_behind_leader = Math.max(0, leader.current_lap - dt.current_lap);
          dt.laps_behind_prev = Math.max(0, prev.current_lap - dt.current_lap);

          const finGap = this.finish_gaps.get(dt.driver_id);
          if (dt.is_finished && finGap !== undefined) {
            dt.gap_to_leader = finGap;
            dt.interval = this.finish_intervals.get(dt.driver_id) ?? finGap;
            dt.gap_frozen = true;
          } else if (dt.laps_behind_leader >= 1) {
            dt.gap_to_leader = dt.laps_behind_leader;
            dt.interval = dt.laps_behind_prev;
            dt.gap_frozen = false;
          } else {
            const caution =
              dt.in_pit ||
              this.flags.safety_car ||
              this.flags.yellow_flag ||
              this.flags.sector_1 ||
              this.flags.sector_2 ||
              this.flags.sector_3;
            const prevGap = this.lastLiveGaps.get(dt.driver_id);
            if (caution && prevGap !== undefined) {
              dt.gap_to_leader = prevGap[0];
              dt.interval = prevGap[1];
              dt.gap_frozen = true;
            } else {
              const vLeader = Math.max(dt.speed_mps, leader.speed_mps, packSpeed, 10.0);
              const vPrev = Math.max(dt.speed_mps, prev.speed_mps, packSpeed, 10.0);
              dt.gap_to_leader = round3(Math.max(0.0, leader.d_race_m - dt.d_race_m) / vLeader);
              dt.interval = round3(Math.max(0.0, prev.d_race_m - dt.d_race_m) / vPrev);
              dt.gap_frozen = false;
              this.lastLiveGaps.set(dt.driver_id, [dt.gap_to_leader, dt.interval]);
            }
          }
        }
        prev = dt;
      });

      return ranked;
    }

    return driversTelem;
  }

  lapView(driverId: number, now: number): LapView {
    if (this.is_endurance) {
      const car = this.resolveEnduranceCar(driverId);
      if (car) {
        const t = this.lap_timing.getTiming(car.car_number);
        const best = t && Number.isFinite(t.best_lap) ? t.best_lap : null;
        const activeLap = Boolean(t && t.lap_start_time > 0 && !car.is_finished);
        const classBest = this.endurance.class_fastest_laps.get(car.car_class);
        return {
          current: activeLap && t ? round3(Math.max(0.0, now - t.lap_start_time)) : 0.0,
          last: t ? t.last_lap_time : 0.0,
          best,
          lap_count: Math.max(0, Math.floor(car.total_checkpoints / 4)),
          is_fastest: Boolean(classBest !== undefined && best !== null && best === classBest),
          last_recorded_at: t ? t.last_lap_recorded_at : 0.0,
          lap_start: activeLap && t ? t.lap_start_time : 0.0,
        };
      }
    }

    const d = this.lap_timing.getTiming(driverId);
    const activeLap = Boolean(d && d.lap_start_time > 0 && !d.finish_recorded && !d.best_lap_locked);
    return {
      current: activeLap && d ? round3(Math.max(0.0, now - d.lap_start_time)) : 0.0,
      last: d ? d.last_lap_time : 0.0,
      best: d && Number.isFinite(d.best_lap) ? d.best_lap : null,
      lap_count: d ? d.lap_count : 0,
      is_fastest: this.lap_timing.fastest_lap_holder_id === driverId,
      last_recorded_at: d ? d.last_lap_recorded_at : 0.0,
      lap_start: activeLap && d ? d.lap_start_time : 0.0,
    };
  }

  private buildLapTimingList(now?: number): DriverLapTimingPublic[] {
    const ts = now ?? nowTimestamp();
    const timings: DriverLapTimingPublic[] = [];
    for (const [driverId, driver] of this.drivers.entries()) {
      const view = this.lapView(driverId, ts);
      if (view.current === 0.0 && view.last === 0.0 && view.best === null && view.lap_count === 0) {
        continue;
      }
      timings.push({
        driver_id: driverId,
        driver_name: driver.name,
        current_lap_time: view.current,
        last_lap_time: view.last,
        best_lap: view.best,
        lap_count: view.lap_count,
        is_fastest_overall: view.is_fastest,
      });
    }
    return timings;
  }

  private buildQualifyingState(): QualifyingState | null {
    if (this.session_mode !== "qualifying") return null;
    if (!this.qualifying.active) this.qualifying.activate();
    return {
      phase: this.qualifying.phase,
      display_time: this.qualifying.display_time,
      session_best: Number.isFinite(this.lap_timing.overall_fastest_lap)
        ? this.lap_timing.overall_fastest_lap
        : null,
    };
  }

  tick(): boolean {
    const now = nowTimestamp();
    this.lap_timing.updateCurrentTimes(now);
    let changed = this.monitorFlags();
    if (this.flag_manager.monitorAutoYellowFlags(now, this.drivers, this.drivers_telemetry)) {
      changed = true;
    }
    const before = this.flag_manager.yellow_alerts.length;
    this.flag_manager.cleanExpiredYellowAlerts(now);
    if (this.flag_manager.yellow_alerts.length !== before) {
      changed = true;
    }
    return changed;
  }

  getRaceData(now?: number): RaceDataResponse {
    const ts = now ?? nowTimestamp();
    return {
      flags: { ...this.flags },
      flag_events: this.getFlagEvents(),
      active_penalty: this.active_penalty ? { ...this.active_penalty } : null,
      drivers: Array.from(this.drivers.values()).map((d) => ({
        ...d,
        penalty_log: [...d.penalty_log],
      })),
      race_state: this.race_state,
      log_entries: [...this.log_entries],
      online_users: [],
      online_admins: [],
      yellow_alerts: [...this.yellow_alerts],
      leader_lap: this.leader_lap,
      total_laps: this.resolveTotalLaps(),
      drivers_telemetry: this.buildPublicTelemetryList(ts),
      driver_lap_timings: this.buildLapTimingList(ts),
      qualifying_state: this.buildQualifyingState(),
      overall_fastest_lap: this.overallFastestView(),
      fastest_lap_holder: this.fastestHolderView(),
      session_mode: this.session_mode,
      endurance_state: this.is_endurance
        ? this.endurance.buildPublicState(this.team_logos, ts, this.lap_timing)
        : null,
      race_elapsed_secs: this.race_elapsed_secs,
      team_logos: { ...this.team_logos },
      broadcast_focus: this.broadcast_focus,
      graphics_active: this.graphics_active,
      show_grid: this.show_grid,
      grid_title: this.grid_title,
      grid_title_image: this.grid_title_image,
      sponsors: [...this.sponsors],
    };
  }

  private overallFastestView(): number | null {
    if (this.is_endurance) {
      const vals = Array.from(this.endurance.class_fastest_laps.values()).filter((v) => v > 0);
      return vals.length > 0 ? Math.min(...vals) : null;
    }
    return Number.isFinite(this.lap_timing.overall_fastest_lap)
      ? this.lap_timing.overall_fastest_lap
      : null;
  }

  private fastestHolderView(): string | null {
    if (this.is_endurance) {
      const best = this.overallFastestView();
      if (best === null) return null;
      for (const [cls, val] of this.endurance.class_fastest_laps.entries()) {
        if (val === best) return this.endurance.class_fastest_lap_holders.get(cls) ?? null;
      }
      return null;
    }
    return this.lap_timing.fastest_lap_holder_name || null;
  }

  private resolveDriverGiveBack(
    driverNumber: number,
    endCar: EnduranceCarState | null,
    ts: number,
  ): [boolean, number | null, number] {
    const direct = this.penalty_manager.getGiveBackStatus(driverNumber, ts);
    if (!direct[0] && endCar && endCar.car_number !== driverNumber) {
      return this.penalty_manager.getGiveBackStatus(endCar.car_number, ts);
    }
    return direct;
  }

  getDriverHudData(
    driverNumber: number,
    positions?: Map<number, number>,
    now?: number,
  ): DriverHudData {
    const ts = now ?? nowTimestamp();
    this.monitorFlags();

    const driver = this.drivers.get(driverNumber) ?? null;
    const endCar = this.is_endurance ? this.resolveEnduranceCar(driverNumber, driver?.name) : null;
    const view = this.lapView(driverNumber, ts);
    const telem = this.drivers_telemetry.get(driverNumber);
    const [gbActive, gbTarget, gbRem] = this.resolveDriverGiveBack(driverNumber, endCar, ts);

    return {
      driver: driver ? { ...driver, penalty_log: [...driver.penalty_log] } : null,
      flags: { ...this.flags },
      flag_events: this.getFlagEvents(),
      active_penalty: this.active_penalty ? { ...this.active_penalty } : null,
      current_lap_time: view.current,
      last_lap_time: view.last,
      best_lap: view.best,
      personal_position: endCar
        ? endCar.overall_position
        : telem
          ? ((positions ?? this.computePositions()).get(driverNumber) ?? 0)
          : 0,
      personal_lap: endCar ? endCar.total_laps : (telem?.current_lap ?? 0),
      time_diff: endCar ? endCar.gap_to_overall_leader : (telem?.time_diff ?? 0.0),
      total_laps: endCar ? 0 : this.resolveTotalLaps(),
      leader_lap: this.leader_lap,
      give_back_active: gbActive,
      give_back_target_number: gbTarget,
      give_back_remaining_seconds: gbRem,
      car_class: endCar ? endCar.car_class : null,
      class_position: endCar ? endCar.class_position : null,
      gap_to_class_leader: endCar ? endCar.gap_to_class_leader : null,
    };
  }

  getRaceSessionState(now?: number): RaceSessionState {
    const ts = now ?? nowTimestamp();
    const track = this.track_manager.getTrackDef();
    return {
      track_name: track ? track.track_name : null,
      total_laps: this.resolveTotalLaps(),
      leader_lap: this.leader_lap,
      race_elapsed_secs: this.race_elapsed_secs,
      drivers_telemetry: this.buildPublicTelemetryList(ts),
      flags: { ...this.flags },
      flag_events: this.getFlagEvents(),
      driver_lap_timings: this.buildLapTimingList(ts),
      qualifying_state: this.buildQualifyingState(),
      overall_fastest_lap: this.overallFastestView(),
      fastest_lap_holder: this.fastestHolderView(),
      session_mode: this.session_mode,
      endurance_state: this.is_endurance
        ? this.endurance.buildPublicState(this.team_logos, ts, this.lap_timing)
        : null,
    };
  }

  // ─── Race Lifecycle ─────────────────────────────────────────────────

  startGridSequence(): void {
    this.sequence_start_time = nowTimestamp();
    this.race_state = RaceState.RACING;
    this.log("GRID SEQUENCE STARTED");
  }

  onGreenFlagStart(now?: number): void {
    const t = now ?? nowTimestamp();
    this.lap_timing.initializeGridLapAnchors(Array.from(this.drivers.keys()), t);
    if (this.is_endurance) {
      for (const car of this.endurance.cars.values()) {
        const existing = this.lap_timing.getTiming(car.car_number);
        if (car.total_laps === 0 && (!existing || existing.lap_start_time <= 0.0)) {
          this.lap_timing.anchor(car.car_number, t);
        }
      }
    }
  }

  endRace(now?: number): void {
    this.flags.checkered_flag = true;
    this.race_state = RaceState.FINISHED;
    this.log("RACE FINISHED - CHECKERED FLAG");

    if (this.is_endurance) {
      this.endurance.phase = "finished";
      for (const [cNum, car] of this.endurance.cars.entries()) {
        if (!car.is_finished) {
          car.is_finished = true;
          if (!this.endurance.finish_order.includes(cNum)) {
            this.endurance.finish_order.push(cNum);
          }
        }
        const telem = this.drivers_telemetry.get(cNum);
        if (telem) telem.is_finished = true;
      }
    } else {
      const totalLaps = this.resolveTotalLaps();
      if (totalLaps > 0) {
        for (const [did, telem] of this.drivers_telemetry.entries()) {
          if (telem.current_lap >= totalLaps && !telem.is_finished) {
            this.recordSprintFinish(did, telem, now);
          }
        }
      }
    }

    this.log("=== FINAL PENALTY SUMMARY ===");
    for (const d of this.drivers.values()) {
      if (d.total_penalty_seconds > 0) {
        this.log(`  #${d.number} ${d.name} - Total: ${d.total_penalty_seconds}s`);
      }
    }
    this.log("=============================");
  }

  private resetSessionState(): void {
    this.flag_manager.reset();
    this.penalty_manager.reset();
    this.lap_timing.reset();
    this.qualifying.reset();
    this.endurance.reset();
    this.sequence_start_time = 0.0;
    this.cef_total_laps = 0;
    this.race_elapsed_secs = 0.0;
    this.leader_lap = 0;
    this.grid_set = false;
    this.finish_order = [];
    this.finish_times.clear();
    this.finish_gaps.clear();
    this.finish_intervals.clear();
    this.lastLiveGaps.clear();
    this.broadcast_focus = null;
    this.race_state = RaceState.PRE_RACE;
  }

  resetRace(): void {
    this.resetSessionState();
    this.drivers.clear();
    this.drivers_telemetry.clear();
    this.rebuildNameCache();
    this.log_file = `logs/race_${formatWibDate(true)}.txt`;
    this.log("RACE RESET - ALL DATA CLEARED");
    if (this.is_endurance && this.endurance.cars.size > 0) {
      this.syncEnduranceCarsToDrivers();
    }
  }

  restartRace(): void {
    this.resetSessionState();
    for (const telem of this.drivers_telemetry.values()) {
      telem.reset();
    }
    for (const driver of this.drivers.values()) {
      driver.blue_flag = false;
    }
    this.log("RACE RESTARTED - positions reset, drivers kept");
    if (this.is_endurance && this.endurance.cars.size > 0) {
      this.syncEnduranceCarsToDrivers();
    }
  }

  setGrid(): void {
    for (const telem of this.drivers_telemetry.values()) {
      telem.reset();
    }
    this.grid_set = true;
    this.leader_lap = 0;
    if (this.is_endurance && this.endurance.cars.size > 0) {
      this.endurance.updateStandingsAndGaps(this.track_manager);
    }
    this.log(`GRID SET - ${this.drivers_telemetry.size} drivers`);
  }

  // ─── Drivers ────────────────────────────────────────────────────────

  static normalizeDriverName(name: string): string {
    return EnduranceEngine.normalizeName(name);
  }

  matchDriverByName(name: string): number | null {
    if (!name) return null;
    const direct =
      this.nameToNumber.get(name.toLowerCase()) ?? this.nameToNumber.get(name.trim().toLowerCase());
    if (direct !== undefined) return direct;

    if (this.is_endurance) {
      const matchedCar = this.endurance.matchCarByDriverName(name);
      if (matchedCar !== null) return matchedCar;
    }

    const norm = RaceControl.normalizeDriverName(name);
    if (!norm) return null;
    const cached = this.nameToNumber.get(norm);
    if (cached !== undefined) return cached;

    const normParts = norm.split(" ");
    const nLast = normParts[normParts.length - 1];
    if (nLast) {
      const candidates = new Set<number>();
      for (const d of this.drivers.values()) {
        const dParts = RaceControl.normalizeDriverName(d.name).split(" ");
        if (dParts[dParts.length - 1] === nLast) candidates.add(d.number);
      }
      if (candidates.size === 1) {
        return candidates.values().next().value ?? null;
      }
    }
    return null;
  }

  private indexName(name: string, number: number): void {
    if (!name) return;
    this.nameToNumber.set(name.toLowerCase(), number);
    this.nameToNumber.set(name.trim().toLowerCase(), number);
    const norm = RaceControl.normalizeDriverName(name);
    if (norm) this.nameToNumber.set(norm, number);
  }

  rebuildNameCache(): void {
    this.nameToNumber.clear();
    for (const d of this.drivers.values()) {
      this.indexName(d.name, d.number);
    }
    if (this.is_endurance) {
      for (const [cNum, car] of this.endurance.cars.entries()) {
        for (const rName of car.roster) {
          this.indexName(rName, cNum);
        }
      }
    }
    this.classMapCache = null;
  }

  syncEnduranceCarsToDrivers(): void {
    if (this.endurance.cars.size === 0) return;

    if (this.is_endurance) {
      for (const dNum of Array.from(this.drivers.keys())) {
        if (!this.endurance.cars.has(dNum)) {
          this.removeDriver(dNum);
        }
      }
    }

    for (const [cNum, car] of this.endurance.cars.entries()) {
      const activeName = car.active_driver ?? car.roster[0] ?? `Car #${cNum}`;
      const teamDisplay = car.car_class ? `${car.team_name} [${car.car_class}]` : car.team_name;
      const existingDriver = this.drivers.get(cNum);
      const gridPos =
        car.grid_position > 0
          ? car.grid_position
          : existingDriver && existingDriver.grid_position > 0
            ? existingDriver.grid_position
            : cNum;
      car.grid_position = gridPos;

      const activeIdx = car.roster.includes(activeName) ? car.roster.indexOf(activeName) : 0;
      const activePhoto = car.driver_photos[activeIdx] ?? car.driver_photos[0] ?? "";

      if (existingDriver) {
        existingDriver.name = activeName;
        existingDriver.team = teamDisplay;
        existingDriver.color = car.color;
        existingDriver.grid_position = gridPos;
        existingDriver.photo_url = activePhoto;
      } else {
        this.addDriver(cNum, activeName, teamDisplay, car.color, gridPos, activePhoto);
      }
    }

    this.rebuildNameCache();
    this.endurance.updateStandingsAndGaps(this.track_manager);
    this.log(`RACE CONTROL: Synchronized ${this.endurance.cars.size} endurance cars into drivers grid.`);
  }

  addDriver(
    number: number,
    name: string,
    team: string,
    color: string,
    gridPosition: number,
    photoUrl = "",
  ): void {
    const existing = this.drivers.get(number);
    if (existing) {
      const nameChanged = existing.name !== name;
      existing.name = name;
      existing.team = team;
      existing.color = color;
      existing.grid_position = gridPosition;
      if (photoUrl) existing.photo_url = photoUrl;
      if (nameChanged) {
        this.rebuildNameCache();
      } else {
        this.indexName(name, number);
      }
    } else {
      this.drivers.set(number, createDriver(number, name, team, color, gridPosition, photoUrl));
      this.indexName(name, number);
    }
    this.classMapCache = null;
    this.log(`DRIVER ADDED: #${number} ${name} (${team}) - Grid P${gridPosition}`);
  }

  renumberDriver(
    oldNumber: number,
    newNumber: number,
    name: string,
    team: string,
    color: string,
    gridPosition: number,
    photoUrl?: string,
  ): void {
    const existing = this.drivers.get(oldNumber);
    if (!existing) {
      this.addDriver(newNumber, name, team, color, gridPosition, photoUrl ?? "");
      return;
    }

    existing.number = newNumber;
    existing.name = name;
    existing.team = team;
    existing.color = color;
    existing.grid_position = gridPosition;
    if (photoUrl !== undefined) existing.photo_url = photoUrl;

    if (oldNumber !== newNumber) {
      this.drivers.delete(oldNumber);
      this.drivers.set(newNumber, existing);

      const moveMapEntry = <T>(m: Map<number, T>): void => {
        const val = m.get(oldNumber);
        if (val !== undefined) {
          m.delete(oldNumber);
          m.set(newNumber, val);
        }
      };

      moveMapEntry(this.drivers_telemetry);
      moveMapEntry(this.finish_times);
      moveMapEntry(this.finish_gaps);
      moveMapEntry(this.finish_intervals);
      moveMapEntry(this.lastLiveGaps);
      this.finish_order = this.finish_order.map((id) => (id === oldNumber ? newNumber : id));
      if (this.broadcast_focus === oldNumber) {
        this.broadcast_focus = newNumber;
      }
      this.penalty_manager.renumberDriver(oldNumber, newNumber);
    }

    this.lap_timing.renumberDriver(oldNumber, newNumber, name);
    this.rebuildNameCache();
    this.log(
      oldNumber !== newNumber
        ? `DRIVER RENUMBERED: #${oldNumber} -> #${newNumber} ${name} (${team})`
        : `DRIVER UPDATED: #${newNumber} ${name} (${team})`,
    );
  }

  removeDriver(number: number): void {
    const driver = this.drivers.get(number);
    if (driver) {
      this.drivers.delete(number);
      this.drivers_telemetry.delete(number);
      this.lap_timing.resetDriver(number);
      this.finish_order = this.finish_order.filter((id) => id !== number);
      this.finish_times.delete(number);
      this.finish_gaps.delete(number);
      this.finish_intervals.delete(number);
      this.lastLiveGaps.delete(number);
      if (this.broadcast_focus === number) {
        this.broadcast_focus = null;
      }
      this.rebuildNameCache();
      this.log(`DRIVER REMOVED: #${number} ${driver.name}`);
    }
  }

  clearDrivers(): void {
    this.drivers.clear();
    this.drivers_telemetry.clear();
    this.lap_timing.reset();
    this.penalty_manager.reset();
    this.finish_order = [];
    this.finish_times.clear();
    this.finish_gaps.clear();
    this.finish_intervals.clear();
    this.lastLiveGaps.clear();
    this.broadcast_focus = null;
    this.rebuildNameCache();
    this.log("ALL DRIVERS CLEARED");
  }

  // ─── External Controls & Track ──────────────────────────────────────

  updateRaceTime(secs: number | null, force = false): boolean {
    if (this.race_state === RaceState.FINISHED) return false;
    if (secs === null || !Number.isFinite(secs) || secs < 0.0) return false;

    if (!force && this.race_elapsed_secs > 0.0) {
      const isCountdown = this.session_mode === "qualifying" || this.session_mode === "endurance";
      if (isCountdown) {
        // Countdown timer ticks DOWN: reject small upward jitter spikes.
        const upwardJump = secs - this.race_elapsed_secs;
        if (upwardJump > 0.0 && upwardJump <= config.TIMER_JITTER_WINDOW_SECS) {
          return false;
        }
      } else {
        // Sprint elapsed timer ticks UP: reject small downward jitter spikes.
        const downwardJump = this.race_elapsed_secs - secs;
        if (downwardJump > 0.0 && downwardJump <= config.TIMER_JITTER_WINDOW_SECS) {
          return false;
        }
      }
    }

    this.race_elapsed_secs = secs;
    return true;
  }

  setCefTotalLaps(total: number): void {
    if (total > 0 && total !== this.cef_total_laps) {
      this.cef_total_laps = total;
      this.log(`TOTAL LAPS SET: ${total} (from CEF setLap)`);
    }
  }

  loadTrackDef(jsonStr: string): string {
    const name = this.track_manager.loadTrackDef(jsonStr);
    const track = this.track_manager.getTrackDef();
    this.cef_total_laps = 0;
    this.log(
      `TRACK LOADED: ${name} (${track ? track.centerline.length : 0} pts, ${track ? track.pit_lane.length : 0} pit pts)`,
    );
    return name;
  }

  getTrackDef(): TrackDefinition | null {
    return this.track_manager.getTrackDef();
  }

  // ─── Scoreboard & Laps ──────────────────────────────────────────────

  static computeLapFromCheckpoints(checkpoints: number): [number, number] {
    if (checkpoints <= 0) return [0, 0];
    const lap = Math.floor(checkpoints / 4) + 1;
    const rem = checkpoints % 4;
    return [lap, rem === 2 ? 2 : rem === 3 ? 3 : 1];
  }

  private recordSprintFinish(driverId: number, telem: DriverTelemetry, now?: number): void {
    if (telem.is_finished) return;
    telem.is_finished = true;
    if (!this.finish_order.includes(driverId)) {
      this.finish_order.push(driverId);
    }
    const finishNow = now ?? nowTimestamp();
    this.finish_times.set(driverId, finishNow);

    const track = this.track_manager.getTrackDef();
    if (track && track.total_length_m > 0) {
      // Unfinished cars on lap L have d_race_m in [L * len, (L+1) * len).
      // Place finished cars at (L + 1) * len so they remain strictly ahead in distance & sorting.
      telem.d_race_m = Math.max(telem.d_race_m, (telem.current_lap + 1) * track.total_length_m);
    }

    this.lap_timing.lockBestLap(driverId);

    if (this.finish_order.length === 1) {
      this.finish_gaps.set(driverId, 0.0);
      this.finish_intervals.set(driverId, 0.0);
      return;
    }

    const winnerId = this.finish_order[0]!;
    const prevId = this.finish_order[this.finish_order.length - 2]!;
    const winnerTime = this.finish_times.get(winnerId) ?? finishNow;
    const prevTime = this.finish_times.get(prevId) ?? finishNow;
    const winnerLap = this.drivers_telemetry.get(winnerId)?.current_lap ?? 0;
    const prevLap = this.drivers_telemetry.get(prevId)?.current_lap ?? 0;
    const lapsDownWinner = Math.max(0, winnerLap - telem.current_lap);
    const lapsDownPrev = Math.max(0, prevLap - telem.current_lap);

    if (lapsDownWinner >= 1) {
      this.finish_gaps.set(driverId, lapsDownWinner);
      this.finish_intervals.set(driverId, lapsDownPrev);
    } else {
      this.finish_gaps.set(driverId, round3(Math.max(0.0, finishNow - winnerTime)));
      this.finish_intervals.set(driverId, round3(Math.max(0.0, finishNow - prevTime)));
    }
  }

  updateDriverLapFromCheckpoint(driverId: number, checkpoints: number, now?: number): boolean {
    const [lap, sector] = RaceControl.computeLapFromCheckpoints(checkpoints);
    const telem = this.drivers_telemetry.get(driverId);
    let shouldBroadcast = false;
    const totalLaps = this.resolveTotalLaps(true);

    if (telem) {
      if (telem.is_finished) return false;

      const lastCp = telem.last_checkpoint;
      if (
        lastCp > 0 &&
        checkpoints > 0 &&
        checkpoints < lastCp &&
        lastCp - checkpoints < config.CHECKPOINT_JITTER_WINDOW
      ) {
        return false;
      }

      telem.last_checkpoint = checkpoints > 0 ? Math.max(lastCp, checkpoints) : 0;
      if (sector > 0) telem.current_sector = sector;

      let effectiveLap = lap;
      if (this.is_endurance) {
        const endCar = this.endurance.cars.get(driverId);
        if (endCar && endCar.total_laps > 0) effectiveLap = endCar.total_laps;
      }
      if (totalLaps > 0 && checkpoints >= totalLaps * 4) {
        effectiveLap = Math.min(lap, totalLaps);
      }

      const prevLap = telem.current_lap;
      if (effectiveLap > prevLap) {
        telem.current_lap = effectiveLap;
        shouldBroadcast = true;
        this.log(`CHECKPOINT LAP ${effectiveLap}: Driver #${driverId} (cp=${checkpoints})`);
        if (this.flags.checkered_flag && prevLap > 0) {
          this.recordSprintFinish(driverId, telem, now);
          this.log(`Driver #${driverId} FINISHED race.`);
        }
      }

      if (totalLaps > 0 && checkpoints >= totalLaps * 4 && this.flags.checkered_flag && !telem.is_finished) {
        this.recordSprintFinish(driverId, telem, now);
        this.log(`Driver #${driverId} FINISHED race (last checkpoint).`);
      }
    }

    if (this.drivers.has(driverId)) {
      if (this.is_endurance && this.endurance.cars.size > 0) {
        let maxEnduranceLap = 0;
        for (const c of this.endurance.cars.values()) {
          if (c.total_laps > maxEnduranceLap) maxEnduranceLap = c.total_laps;
        }
        if (maxEnduranceLap > this.leader_lap) {
          this.leader_lap = maxEnduranceLap;
          shouldBroadcast = true;
        }
      } else if (lap > this.leader_lap) {
        this.leader_lap = totalLaps > 0 ? Math.min(lap, totalLaps) : lap;
        shouldBroadcast = true;
      }

      if (totalLaps > 0 && checkpoints >= totalLaps * 4) {
        if (!this.flags.checkered_flag) {
          this.endRace(now);
          shouldBroadcast = true;
        }
        if (telem && !telem.is_finished) {
          this.recordSprintFinish(driverId, telem, now);
          shouldBroadcast = true;
          this.log(`Driver #${driverId} FINISHED race.`);
        }
      }
    }

    return shouldBroadcast;
  }

  isDriverSafelyInPit(driverId: number): boolean {
    const telem = this.drivers_telemetry.get(driverId);
    if (!telem || telem.in_pit) return true;

    if (telem.pos_x !== 0.0 || telem.pos_y !== 0.0) {
      const track = this.track_manager.getTrackDef();
      if (track && track.pit_lane.length > 0) {
        if (
          this.track_manager.isInPit(telem.pos_x, telem.pos_y, config.PIT_SAFE_ENVELOPE_M) &&
          telem.speed_mps <= config.PIT_SAFE_SPEED_MPS
        ) {
          return true;
        }
        if (
          this.track_manager.isInPit(telem.pos_x, telem.pos_y, config.PIT_GARAGE_ENVELOPE_M) &&
          !telem.engine
        ) {
          return true;
        }
      }
    }

    return false;
  }

  processScoreboardEntries(
    scoreboard: ScoreboardEntryInput[],
    setTime: number | null = null,
    totalLaps = 0,
    now?: number,
  ): boolean {
    let shouldBroadcast = false;
    const tickNow = now ?? nowTimestamp();

    let timeUpdated = false;
    if (setTime !== null && Number.isFinite(setTime) && setTime >= 0.0) {
      timeUpdated = this.updateRaceTime(setTime);
      if (this.session_mode === "qualifying" && timeUpdated) {
        const qResult = this.qualifying.processTimer(setTime);
        if (qResult.transition === "session_ended") {
          this.log("QUALIFYING SESSION ENDED — RETURN TO PIT (server-side)");
          this.flags.checkered_flag = true;
          shouldBroadcast = true;
        } else if (qResult.transition === "return_pit_expired") {
          this.log("RETURN TO PIT EXPIRED (server-side) — checking drivers not in pit");
          for (const [did, dObj] of this.drivers.entries()) {
            if (!this.isDriverSafelyInPit(did)) {
              this.applyPenalty(did, "Failed to Return to Pit", 10);
              this.log(`PENALTY: #${dObj.number} ${dObj.name} — Not in pit after qualifying`);
            } else {
              this.log(`OK: #${dObj.number} ${dObj.name} — In pit ✓`);
            }
          }
          shouldBroadcast = true;
        }
      }
    }

    if (this.is_endurance) {
      if (
        this.endurance.processScoreboardEntries(
          scoreboard,
          timeUpdated ? setTime : null,
          this.track_manager,
          this.flags,
          tickNow,
          this.lap_timing,
        )
      ) {
        shouldBroadcast = true;
      }

      for (const [cNum, car] of this.endurance.cars.entries()) {
        const drvObj = this.drivers.get(cNum);
        if (car.active_driver && drvObj && drvObj.name !== car.active_driver) {
          drvObj.name = car.active_driver;
          shouldBroadcast = true;
        }
        const telem = this.telemForCar(cNum, car.active_driver);
        if (telem) {
          if (car.is_finished && !telem.is_finished) {
            telem.is_finished = true;
            shouldBroadcast = true;
          }
          if (car.total_laps > 0 && telem.current_lap !== car.total_laps) {
            telem.current_lap = car.total_laps;
            shouldBroadcast = true;
          }
          if (car.has_blue_flag !== telem.has_blue_flag) {
            car.has_blue_flag = telem.has_blue_flag;
            shouldBroadcast = true;
          }
        }

        const driver =
          drvObj ??
          (car.active_driver
            ? this.drivers.get(this.matchDriverByName(car.active_driver) ?? -1)
            : undefined);
        if (driver) {
          if (telem && driver.blue_flag !== telem.has_blue_flag) {
            driver.blue_flag = telem.has_blue_flag;
            shouldBroadcast = true;
          }
          const syncedPenalty = Math.max(car.penalty_seconds, driver.total_penalty_seconds);
          if (car.penalty_seconds !== syncedPenalty) {
            car.penalty_seconds = syncedPenalty;
            shouldBroadcast = true;
          }
          if (driver.total_penalty_seconds !== syncedPenalty) {
            driver.total_penalty_seconds = syncedPenalty;
            shouldBroadcast = true;
          }
        }
      }

      if (this.endurance.phase === "finished" && this.race_state !== RaceState.FINISHED) {
        this.race_state = RaceState.FINISHED;
        this.flags.checkered_flag = true;
        shouldBroadcast = true;
      }
    }

    if (totalLaps > 0 && !this.is_endurance) {
      this.setCefTotalLaps(totalLaps);
    } else if (this.is_endurance) {
      this.cef_total_laps = 0;
    }

    const resolvedTotalLaps = this.resolveTotalLaps(true);

    for (const entry of scoreboard) {
      const name = entry.name ?? "";
      if (!name.trim()) continue;

      const timeDiff = Number(entry.time_diff ?? entry.timeDiff ?? 0.0) || 0.0;
      const checkpoints = Math.trunc(Number(entry.checkpoints ?? 0) || 0);
      const pos = entry.position ?? {};
      const px = Number(pos.x ?? 0.0) || 0.0;
      const py = Number(pos.y ?? 0.0) || 0.0;
      const pz = Number(pos.z ?? 0.0) || 0.0;
      const isFinEntry = Boolean(entry.is_finished);

      let matchedId = this.matchDriverByName(name);
      if (matchedId === null) {
        const rawExplicit = entry.car_number ?? entry.id ?? entry.number;
        const explicitNum =
          rawExplicit !== undefined && rawExplicit !== null && Number.isFinite(Number(rawExplicit))
            ? Math.trunc(Number(rawExplicit))
            : null;

        let assignedNum: number;
        if (explicitNum !== null && explicitNum > 0 && !this.drivers.has(explicitNum)) {
          assignedNum = explicitNum;
        } else if (this.is_endurance) {
          continue;
        } else {
          assignedNum = 1;
          while (this.drivers.has(assignedNum)) assignedNum += 1;
        }

        this.addDriver(
          assignedNum,
          name.trim() || `Driver #${assignedNum}`,
          "Privateer",
          generateBrightColor(),
          this.drivers.size + 1,
        );
        matchedId = assignedNum;
        shouldBroadcast = true;
      }

      if (this.is_endurance) {
        const endCar = this.endurance.cars.get(matchedId);
        if (
          endCar?.active_driver &&
          RaceControl.normalizeDriverName(name) !==
            RaceControl.normalizeDriverName(endCar.active_driver)
        ) {
          continue;
        }
      }

      let telem = this.drivers_telemetry.get(matchedId);
      if (!telem) {
        telem = new DriverTelemetry();
        this.drivers_telemetry.set(matchedId, telem);
      }

      telem.time_diff = timeDiff;

      if (isFinEntry && !telem.is_finished) {
        this.recordSprintFinish(matchedId, telem, tickNow);
        shouldBroadcast = true;
      }

      if (checkpoints > 0) {
        if (this.updateDriverLapFromCheckpoint(matchedId, checkpoints, tickNow)) {
          shouldBroadcast = true;
        }

        if (!this.is_endurance) {
          const driverName = this.drivers.get(matchedId)?.name ?? name;
          if (
            this.lap_timing.processLapTiming(
              matchedId,
              checkpoints,
              resolvedTotalLaps,
              driverName,
              tickNow,
            )
          ) {
            shouldBroadcast = true;
          }
        }

        if (telem.is_finished) {
          this.lap_timing.lockBestLap(matchedId);
        }
      }

      this.updateDriverPosition(matchedId, px, py, pz, tickNow);
    }

    if (this.monitorFlags()) {
      shouldBroadcast = true;
    }

    return shouldBroadcast;
  }

  updateDriverPosition(driverId: number, x: number, y: number, z: number, now?: number): void {
    let telem = this.drivers_telemetry.get(driverId);
    if (!telem) {
      telem = new DriverTelemetry();
      this.drivers_telemetry.set(driverId, telem);
    }

    if (x === 0 && y === 0) {
      return;
    }

    telem.pos_x = x;
    telem.pos_y = y;
    telem.pos_z = z;

    const track = this.track_manager.getTrackDef();
    if (track) {
      const [trackDist, sector] = this.track_manager.projectToCenterline(x, y);
      telem.prev_track_dist = telem.track_dist;
      telem.track_dist = trackDist;
      telem.current_sector = sector;

      if (track.pit_lane.length > 0) {
        telem.in_pit = this.track_manager.isInPit(x, y);
      }

      if (!telem.is_finished) {
        telem.d_race_m = telem.current_lap * track.total_length_m + telem.track_dist;
      }

      const ts = now ?? nowTimestamp();
      this.penalty_manager.checkPitSpeedLimit(
        driverId,
        this.drivers.get(driverId),
        telem,
        ts,
        (id, inf, sec) => this.applyPenalty(id, inf, sec),
      );
    }
  }

  canTriggerAutoIncident(): boolean {
    if (this.race_state !== RaceState.RACING && !this.flags.green) return false;
    return !(
      this.flags.red_flag ||
      this.flags.safety_car ||
      this.flags.formation_lap ||
      this.flags.checkered_flag
    );
  }

  processTelemetry(inputData: TelemetryInput, now?: number): boolean {
    let collisionSector: number | null = null;
    let engineOffSector: number | null = null;
    const driverId = inputData.driver_id;
    let flagChanged = false;
    const ts = now ?? nowTimestamp();
    const isRegistered = this.drivers.has(driverId);

    let telem = this.drivers_telemetry.get(driverId);
    if (!telem) {
      telem = new DriverTelemetry();
      this.drivers_telemetry.set(driverId, telem);
    }

    const isFirstPacket =
      telem.last_telemetry_at === 0.0 ||
      ts - telem.last_telemetry_at > config.TELEMETRY_IDLE_GAP_SECS;

    const prevHealth = telem.health;
    const prevEngine = telem.engine;

    telem.speed_mps = inputData.speed_mps;
    telem.health = inputData.health;
    telem.engine = inputData.engine;
    telem.fuel = inputData.fuel;
    telem.rpm = inputData.rpm;
    telem.gear = inputData.gear;
    telem.last_telemetry_at = ts;

    if (isFirstPacket) {
      telem.prev_health = inputData.health;
      telem.prev_engine = inputData.engine;
      telem.engine_off_since = 0.0;
    } else {
      telem.prev_health = telem.health > prevHealth ? telem.health : prevHealth;
      telem.prev_engine = prevEngine;

      if (telem.engine) {
        telem.engine_off_since = 0.0;
      } else if (telem.engine_off_since === 0.0) {
        telem.engine_off_since = ts;
      }

      if (isRegistered && this.canTriggerAutoIncident() && !telem.in_pit) {
        if (prevHealth > 0.0 && prevHealth - telem.health >= config.COLLISION_HEALTH_DROP_THRESHOLD) {
          collisionSector = telem.current_sector;
        }

        if ((prevHealth > 0.0 || prevEngine) && !telem.engine) {
          if (
            telem.speed_mps >= config.ENGINE_OFF_FAST_SPEED_MPS ||
            ts - telem.engine_off_since >= config.ENGINE_OFF_DEBOUNCE_SECS
          ) {
            engineOffSector = telem.current_sector;
          }
        }
      }
    }

    if (!isRegistered) return flagChanged;

    const prevPenalty = this.active_penalty;
    const driver = this.drivers.get(driverId);
    const applyCb = (id: number, inf: string, sec: number): void => this.applyPenalty(id, inf, sec);

    this.penalty_manager.checkJumpStart(
      this.sequence_start_time,
      this.flags.green,
      driverId,
      driver,
      telem,
      ts,
      applyCb,
    );
    this.penalty_manager.checkPitSpeedLimit(driverId, driver, telem, ts, applyCb);
    if (this.active_penalty !== prevPenalty) {
      flagChanged = true;
    }

    const driverName = driver ? driver.name : `Driver #${driverId}`;
    if (collisionSector !== null) {
      flagChanged =
        this.flag_manager.applyAutoYellow(collisionSector, "collision", driverId, driverName, ts) ||
        flagChanged;
    }
    if (engineOffSector !== null) {
      flagChanged =
        this.flag_manager.applyAutoYellow(engineOffSector, "engine_off", driverId, driverName, ts) ||
        flagChanged;
    }

    return flagChanged;
  }

  private buildCarSnapshots(): Map<number, CarTrackSnapshot> {
    const snapshots = new Map<number, CarTrackSnapshot>();
    if (this.is_endurance && this.endurance.cars.size > 0) {
      for (const [cNum, car] of this.endurance.cars.entries()) {
        const telem = this.telemForCar(cNum, car.active_driver);
        snapshots.set(cNum, {
          number: cNum,
          name: car.active_driver || car.team_name || `Car #${cNum}`,
          d_race_m: car.d_race_m,
          current_sector: car.current_sector,
          in_pit: car.in_pit,
          speed_mps: telem ? telem.speed_mps : car.current_speed_mps,
          engine: telem ? telem.engine : true,
          is_finished: car.is_finished,
        });
      }
    }

    for (const [dNum, driver] of this.drivers.entries()) {
      if (snapshots.has(dNum)) continue;
      const telem = this.drivers_telemetry.get(dNum);
      if (telem) {
        snapshots.set(dNum, {
          number: dNum,
          name: driver.name,
          d_race_m: telem.d_race_m,
          current_sector: telem.current_sector,
          in_pit: telem.in_pit,
          speed_mps: telem.speed_mps,
          engine: telem.engine,
          is_finished: telem.is_finished,
        });
      }
    }

    return snapshots;
  }

  private syncGiveBackStates(now: number): void {
    for (const [cNum, car] of this.endurance.cars.entries()) {
      const [active, target, rem] = this.penalty_manager.getGiveBackStatus(cNum, now);
      car.give_back_active = active;
      car.give_back_target = target;
      car.give_back_remaining_seconds = rem;
    }

    for (const [dId, driver] of this.drivers.entries()) {
      const endCar =
        this.is_endurance && this.endurance.cars.size > 0
          ? this.resolveEnduranceCar(dId, driver.name)
          : null;
      const [active, target, rem] = this.resolveDriverGiveBack(dId, endCar, now);
      driver.give_back_warning = active;
      driver.give_back_target_number = target;
      driver.give_back_remaining_seconds = rem;

      const telem = this.drivers_telemetry.get(dId);
      if (telem) {
        telem.give_back_active = active;
        telem.give_back_target_number = target;
        telem.give_back_remaining_seconds = rem;
      }
    }
  }

  // ─── Flags & Penalties Proxies ──────────────────────────────────────

  monitorFlags(): boolean {
    const now = nowTimestamp();
    const [flagChanged, penaltyExpired] = this.flag_manager.monitorFlags(
      now,
      this.penalty_manager.active_penalty_end_time,
      this.track_manager.getTrackDef(),
      this.drivers,
      this.drivers_telemetry,
      this.is_endurance ? this.getEnduranceClassMap() : null,
    );
    let changed = flagChanged;
    if (penaltyExpired) {
      this.penalty_manager.clearActivePenalty();
    }

    const snapshots = this.buildCarSnapshots();
    const overtakeChanged = this.penalty_manager.checkYellowFlagOvertakes(
      now,
      this.flags,
      snapshots,
    );
    const giveBackChanged = this.penalty_manager.monitorActiveGiveBacks(
      now,
      snapshots,
      (offenderNumber, infringement, seconds) =>
        this.applyPenalty(offenderNumber, infringement, seconds),
    );
    this.syncGiveBackStates(now);
    if (overtakeChanged || giveBackChanged || this.syncEnduranceBlueFlags()) {
      changed = true;
    }

    return changed;
  }

  private syncEnduranceBlueFlags(): boolean {
    if (!this.is_endurance || this.endurance.cars.size === 0) return false;
    let changed = false;
    for (const [cNum, car] of this.endurance.cars.entries()) {
      const telem = this.telemForCar(cNum, car.active_driver);
      if (!telem) continue;
      if (car.has_blue_flag !== telem.has_blue_flag) {
        car.has_blue_flag = telem.has_blue_flag;
        changed = true;
      }
      const driver =
        this.drivers.get(cNum) ??
        (car.active_driver
          ? this.drivers.get(this.matchDriverByName(car.active_driver) ?? -1)
          : undefined);
      if (driver && driver.blue_flag !== telem.has_blue_flag) {
        driver.blue_flag = telem.has_blue_flag;
        changed = true;
      }
    }
    return changed;
  }

  private getEnduranceClassMap(): Map<number, string> | null {
    if (this.endurance.cars.size === 0) return null;
    const sig = JSON.stringify([
      Array.from(this.endurance.cars.entries()).map(([n, c]) => [n, c.car_class, c.roster]),
      Array.from(this.drivers.entries()).map(([n, d]) => [n, d.name]),
    ]);
    if (this.classMapCache !== null && this.classMapSig === sig) {
      return this.classMapCache;
    }

    const classMap = new Map<number, string>();
    const rosterNorm = new Map<string, string>();
    for (const [n, c] of this.endurance.cars.entries()) {
      classMap.set(n, c.car_class);
      for (const r of c.roster) {
        rosterNorm.set(RaceControl.normalizeDriverName(r), c.car_class);
      }
    }
    for (const [dId, driver] of this.drivers.entries()) {
      if (!classMap.has(dId)) {
        const cls = rosterNorm.get(RaceControl.normalizeDriverName(driver.name));
        if (cls !== undefined) classMap.set(dId, cls);
      }
    }
    this.classMapCache = classMap;
    this.classMapSig = sig;
    return classMap;
  }

  monitorAutoYellowFlags(): boolean {
    return this.flag_manager.monitorAutoYellowFlags(
      nowTimestamp(),
      this.drivers,
      this.drivers_telemetry,
    );
  }

  setBlackFlag(number: number, active: boolean): void {
    const driver = this.drivers.get(number);
    if (driver) {
      driver.black_flag = active;
      this.log(`BLACK FLAG ${active ? "DISQUALIFIED" : "CLEARED"}: #${driver.number} ${driver.name}`);
    }
  }

  applyPenalty(number: number, infringement: string, seconds: number): void {
    const driver = this.drivers.get(number);
    if (driver) {
      this.penalty_manager.applyPenalty(driver, infringement, seconds, nowTimestamp());
    }
    const targetCar = this.is_endurance ? this.resolveEnduranceCar(number, driver?.name) : null;
    if (targetCar) {
      targetCar.penalty_seconds += seconds;
      const carDriver = this.drivers.get(targetCar.car_number);
      if (carDriver) carDriver.total_penalty_seconds = targetCar.penalty_seconds;
      this.log(
        `PENALTY (Endurance): Car #${targetCar.car_number} - ${infringement} +${seconds}s (Total: ${targetCar.penalty_seconds}s)`,
      );
    }
  }

  setGiveBackWarning(number: number): void {
    const driver = this.drivers.get(number);
    if (!driver) return;

    const now = nowTimestamp();
    let targetNumber: number | null = null;
    const snapshots = this.buildCarSnapshots();
    const mySnap = snapshots.get(number);
    if (mySnap) {
      const yellowSectors = getYellowSectors(this.flags);
      const candidates = Array.from(snapshots.values())
        .filter(
          (c) =>
            c.number !== number &&
            c.d_race_m < mySnap.d_race_m &&
            !c.in_pit &&
            !c.is_finished &&
            c.engine &&
            c.speed_mps >= config.GIVE_BACK_VICTIM_SLOW_MPS &&
            (yellowSectors.size === 0 ||
              yellowSectors.has(c.current_sector) ||
              yellowSectors.has(mySnap.current_sector)),
        )
        .sort((a, b) => b.d_race_m - a.d_race_m);
      targetNumber = candidates[0]?.number ?? null;
    }

    this.penalty_manager.setGiveBackWarning(driver, now, targetNumber);
    this.syncGiveBackStates(now);
  }

  convertGiveBackToPenalty(number: number): void {
    const driver = this.drivers.get(number);
    if (!driver) return;
    this.penalty_manager.convertGiveBackToPenalty(driver, nowTimestamp());
    const targetCar = this.is_endurance ? this.resolveEnduranceCar(number, driver.name) : null;
    if (targetCar) {
      targetCar.penalty_seconds = driver.total_penalty_seconds;
    }
  }

  resetPenalties(): void {
    this.penalty_manager.resetAllPenalties(this.drivers);
    for (const car of this.endurance.cars.values()) {
      car.penalty_seconds = 0;
    }
  }

  // ─── Realtime Payload Builders ──────────────────────────────────────

  resolveDriverByName(name: string): number | null {
    return name ? this.matchDriverByName(name) : null;
  }

  private telemForCar(carNumber: number, activeDriver: string | null): DriverTelemetry | null {
    const direct = this.drivers_telemetry.get(carNumber);
    if (direct) return direct;
    if (!activeDriver) return null;
    const alt = this.matchDriverByName(activeDriver);
    return alt !== null ? (this.drivers_telemetry.get(alt) ?? null) : null;
  }

  computePositions(): Map<number, number> {
    const result = new Map<number, number>();
    if (this.is_endurance && this.endurance.cars.size > 0) {
      for (const [n, c] of this.endurance.cars.entries()) {
        result.set(n, c.overall_position);
      }
      return result;
    }

    const entries = Array.from(this.drivers_telemetry.entries()).filter(([did]) =>
      this.drivers.has(did),
    );

    if (this.session_mode === "qualifying") {
      const timing = this.lap_timing.getAllTimings();
      const ranked = [...entries].sort(([didA], [didB]) => {
        const ta = timing.get(didA);
        const tb = timing.get(didB);
        const bestA = ta && Number.isFinite(ta.best_lap) ? ta.best_lap : Number.POSITIVE_INFINITY;
        const bestB = tb && Number.isFinite(tb.best_lap) ? tb.best_lap : Number.POSITIVE_INFINITY;
        if (bestA !== bestB) return bestA - bestB;
        const la = Number.isFinite(bestA) && ta ? ta.last_lap_recorded_at : Number.POSITIVE_INFINITY;
        const lb = Number.isFinite(bestB) && tb ? tb.last_lap_recorded_at : Number.POSITIVE_INFINITY;
        return la !== lb ? la - lb : didA - didB;
      });
      ranked.forEach(([did], idx) => result.set(did, idx + 1));
      return result;
    }

    const finishPos = new Map<number, number>();
    this.finish_order.forEach((did, idx) => finishPos.set(did, idx));
    const hasDistance = entries.some(([, t]) => t.d_race_m > 0 || t.is_finished);
    const timing = this.lap_timing.getAllTimings();

    const ranked = [...entries].sort(([didA, ta], [didB, tb]) => {
      if (ta.current_lap !== tb.current_lap) return tb.current_lap - ta.current_lap;
      if (hasDistance) {
        const fa = ta.is_finished ? (finishPos.get(didA) ?? 999999) : 999999;
        const fb = tb.is_finished ? (finishPos.get(didB) ?? 999999) : 999999;
        return fa !== fb ? fa - fb : tb.d_race_m - ta.d_race_m;
      }
      const cpA = timing.get(didA)?.last_cp ?? 0;
      const cpB = timing.get(didB)?.last_cp ?? 0;
      return cpA !== cpB ? cpB - cpA : ta.time_diff - tb.time_diff;
    });

    ranked.forEach(([did], idx) => result.set(did, idx + 1));
    return result;
  }

  buildHudPayload(
    driverNumber: number,
    positions: Map<number, number>,
    blackFlags?: string[],
    now?: number,
  ): Record<string, unknown> {
    const ts = now ?? nowTimestamp();
    const driver = this.drivers.get(driverNumber) ?? null;
    const endCar =
      this.is_endurance && this.endurance.cars.size > 0
        ? this.resolveEnduranceCar(driverNumber, driver?.name)
        : null;
    const telem = this.drivers_telemetry.get(driverNumber);
    const view = this.lapView(driverNumber, ts);
    const [gbActive, gbTarget, gbRem] = this.resolveDriverGiveBack(driverNumber, endCar, ts);

    const gap = endCar ? endCar.gap_to_overall_leader : telem ? telem.time_diff / 1000.0 : 0.0;
    const blue = Boolean(driver?.blue_flag || telem?.has_blue_flag || endCar?.has_blue_flag);
    const resolvedBlackFlags =
      blackFlags ??
      Array.from(this.drivers.values())
        .filter((d) => d.black_flag)
        .map((d) => `#${d.number} ${d.name}`);

    return {
      t: "hud",
      driver:
        driver || endCar
          ? {
              number: endCar ? endCar.car_number : driverNumber,
              name: endCar?.active_driver || driver?.name || "",
              team: endCar ? endCar.team_name : (driver?.team ?? ""),
              color: endCar ? endCar.color : (driver?.color ?? "#E10600"),
              black_flag: Boolean(driver?.black_flag),
            }
          : null,
      flags: { ...this.flags },
      seq_start: this.sequence_start_time,
      penalty: this.active_penalty ? { ...this.active_penalty } : null,
      yellow_alerts: [...this.yellow_alerts],
      black_flags: resolvedBlackFlags,
      blue_flag: blue,
      give_back: {
        active: gbActive,
        target: gbTarget,
        remaining: gbActive ? Math.round(gbRem) : 0,
      },
      pos: endCar ? endCar.overall_position : (positions.get(driverNumber) ?? 0),
      lap: endCar ? endCar.total_laps : (telem?.current_lap ?? 0),
      total_laps: endCar ? 0 : this.resolveTotalLaps(),
      leader_lap: this.leader_lap,
      gap: round3(gap),
      car_class: endCar ? endCar.car_class : null,
      class_pos: endCar ? endCar.class_position : null,
      class_gap: endCar ? round3(endCar.gap_to_class_leader) : null,
      class_interval: endCar ? round3(endCar.interval_in_class) : null,
      last_lap: view.last ? round3(view.last) : 0.0,
      best_lap: view.best ? round3(view.best) : null,
      lap_start: view.lap_start,
      cur_lap_t: view.current,
      lap_seq: endCar?.is_finished ? 0 : view.lap_count,
      mode: this.session_mode,
    };
  }

  buildLiveFrame(): Array<[number, number, number, number, number, number, number, number, number]> {
    const now = nowTimestamp();
    const rows: Array<[number, number, number, number, number, number, number, number, number]> = [];
    const round1 = (n: number): number => Math.round(n * 10) / 10;
    const isFresh = (t: DriverTelemetry | null | undefined): t is DriverTelemetry =>
      Boolean(t && t.last_telemetry_at > 0 && now - t.last_telemetry_at < 2.5);

    const pushRow = (
      id: number,
      x: number,
      y: number,
      dRace: number,
      speed: number,
      inPit: boolean,
      sector: number,
      t: DriverTelemetry | null | undefined,
    ): void => {
      if (x === 0.0 && y === 0.0) return;
      const live = isFresh(t);
      rows.push([
        id,
        round1(x),
        round1(y),
        round1(dRace),
        round1(live ? t.speed_mps : speed),
        live ? round3(t.rpm) : -1,
        live ? t.gear : -99,
        inPit ? 1 : 0,
        sector,
      ]);
    };

    if (this.is_endurance && this.endurance.cars.size > 0) {
      for (const [cNum, car] of this.endurance.cars.entries()) {
        pushRow(
          cNum,
          car.pos_x,
          car.pos_y,
          car.d_race_m,
          car.current_speed_mps,
          car.in_pit,
          car.current_sector,
          this.telemForCar(cNum, car.active_driver),
        );
      }
      return rows;
    }

    for (const [did, t] of this.drivers_telemetry.entries()) {
      if (!this.drivers.has(did)) continue;
      pushRow(did, t.pos_x, t.pos_y, t.d_race_m, t.speed_mps, t.in_pit, t.current_sector, t);
    }
    return rows;
  }
}
