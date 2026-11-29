import { config } from "./config.js";

export interface DriverLapTiming {
  last_cp: number;
  lap_start_time: number;
  current_lap_time: number;
  last_lap_time: number;
  best_lap: number;
  lap_count: number;
  last_lap_recorded_at: number;
  finish_recorded: boolean;
  best_lap_locked: boolean;
}

function createDriverLapTiming(): DriverLapTiming {
  return {
    last_cp: 0,
    lap_start_time: 0.0,
    current_lap_time: 0.0,
    last_lap_time: 0.0,
    best_lap: Number.POSITIVE_INFINITY,
    lap_count: 0,
    last_lap_recorded_at: 0.0,
    finish_recorded: false,
    best_lap_locked: false,
  };
}

export class LapTimingEngine {
  private timings = new Map<number, DriverLapTiming>();
  private driverNames = new Map<number, string>();
  overall_fastest_lap: number = Number.POSITIVE_INFINITY;
  fastest_lap_holder_id: number | null = null;
  fastest_lap_holder_name = "";

  private getOrCreate(driverId: number): DriverLapTiming {
    let existing = this.timings.get(driverId);
    if (!existing) {
      existing = createDriverLapTiming();
      this.timings.set(driverId, existing);
    }
    return existing;
  }

  private recordValidLap(
    driverId: number,
    d: DriverLapTiming,
    lapTime: number,
    ts: number,
    driverName: string,
  ): boolean {
    if (!(lapTime >= config.LAP_MIN_SECS && lapTime < config.LAP_MAX_SECS)) {
      return false;
    }
    d.lap_count += 1;
    d.last_lap_time = lapTime;
    d.last_lap_recorded_at = ts;
    if (driverName) {
      this.driverNames.set(driverId, driverName);
    }
    if (lapTime < d.best_lap) {
      d.best_lap = lapTime;
    }
    if (lapTime < this.overall_fastest_lap) {
      this.overall_fastest_lap = lapTime;
      this.fastest_lap_holder_id = driverId;
      this.fastest_lap_holder_name = driverName || this.driverNames.get(driverId) || "";
    }
    return true;
  }

  private recomputeOverallFastest(): void {
    this.overall_fastest_lap = Number.POSITIVE_INFINITY;
    this.fastest_lap_holder_id = null;
    this.fastest_lap_holder_name = "";
    for (const [driverId, d] of this.timings.entries()) {
      if (Number.isFinite(d.best_lap) && d.best_lap < this.overall_fastest_lap) {
        this.overall_fastest_lap = d.best_lap;
        this.fastest_lap_holder_id = driverId;
        this.fastest_lap_holder_name = this.driverNames.get(driverId) ?? "";
      }
    }
  }

  getTiming(driverId: number): DriverLapTiming | undefined {
    return this.timings.get(driverId);
  }

  getAllTimings(): Map<number, DriverLapTiming> {
    return this.timings;
  }

  processLapTiming(
    driverId: number,
    checkpoints: number,
    totalLaps: number,
    driverName = "",
    now?: number,
  ): boolean {
    const d = this.getOrCreate(driverId);
    if (driverName) {
      this.driverNames.set(driverId, driverName);
    }
    if (d.best_lap_locked) {
      return false;
    }

    const ts = now ?? Date.now() / 1000;

    if (d.last_cp > 0 && checkpoints === 0) {
      d.last_cp = 0;
      d.lap_start_time = ts;
      d.current_lap_time = 0.0;
      d.finish_recorded = false;
      return true;
    }

    if (d.last_cp > 0 && checkpoints < d.last_cp) {
      if (d.last_cp - checkpoints < config.CHECKPOINT_JITTER_WINDOW) {
        if (d.lap_start_time > 0) {
          d.current_lap_time = Math.max(0.0, ts - d.lap_start_time);
        }
        return false;
      }
      d.last_cp = checkpoints;
      d.lap_start_time = ts;
      d.current_lap_time = 0.0;
      d.finish_recorded = false;
      return true;
    }

    if (d.last_cp === 0 && checkpoints > 0) {
      if (d.lap_start_time <= 0) {
        d.last_cp = checkpoints;
        d.lap_start_time = ts;
        d.current_lap_time = 0.0;
        return true;
      }
      if (checkpoints < 4) {
        d.last_cp = checkpoints;
        d.current_lap_time = Math.max(0.0, ts - d.lap_start_time);
        return true;
      }
      // Anchored at race start and jumped straight to lap completion (CP >= 4): fall through.
    }

    if (checkpoints <= d.last_cp) {
      if (d.lap_start_time > 0) {
        d.current_lap_time = Math.max(0.0, ts - d.lap_start_time);
      }
      return false;
    }

    const prevLap = Math.floor(d.last_cp / 4);
    const currLap = Math.floor(checkpoints / 4);
    if (d.lap_start_time > 0) {
      d.current_lap_time = Math.max(0.0, ts - d.lap_start_time);
    }

    const isNewLap = currLap > prevLap;
    const isFinal = totalLaps > 0 && checkpoints >= totalLaps * 4 && !d.finish_recorded;
    let newLapRecorded = false;

    if ((isNewLap || isFinal) && d.lap_start_time > 0) {
      newLapRecorded = this.recordValidLap(
        driverId,
        d,
        ts - d.lap_start_time,
        ts,
        driverName,
      );
      if (isFinal) {
        d.finish_recorded = true;
      }
      d.lap_start_time = ts;
      d.current_lap_time = 0.0;
    }

    d.last_cp = checkpoints;
    return newLapRecorded;
  }

  recordCrossing(driverId: number, now: number, driverName = ""): number | null {
    const d = this.getOrCreate(driverId);
    if (d.best_lap_locked || d.lap_start_time <= 0) {
      return null;
    }
    const lapTime = now - d.lap_start_time;
    const recorded = this.recordValidLap(driverId, d, lapTime, now, driverName);
    d.lap_start_time = now;
    d.current_lap_time = 0.0;
    return recorded ? lapTime : null;
  }

  anchor(driverId: number, now: number): void {
    const d = this.getOrCreate(driverId);
    d.lap_start_time = now;
    d.current_lap_time = 0.0;
  }

  hasRunningLaps(): boolean {
    for (const d of this.timings.values()) {
      if (d.lap_start_time > 0 && !d.best_lap_locked && !d.finish_recorded) {
        return true;
      }
    }
    return false;
  }

  lockBestLap(driverId: number): void {
    const d = this.timings.get(driverId);
    if (d) {
      d.best_lap_locked = true;
    }
  }

  updateCurrentTimes(now?: number): void {
    const ts = now ?? Date.now() / 1000;
    for (const d of this.timings.values()) {
      if (d.lap_start_time > 0 && !d.best_lap_locked && !d.finish_recorded) {
        d.current_lap_time = Math.max(0.0, ts - d.lap_start_time);
      }
    }
  }

  initializeGridLapAnchors(driverIds: number[], startTime?: number): void {
    const t = startTime ?? Date.now() / 1000;
    for (const dId of driverIds) {
      const d = this.getOrCreate(dId);
      if (d.lap_count === 0 && d.last_cp === 0) {
        d.lap_start_time = t;
        d.current_lap_time = 0.0;
      }
    }
  }

  resetLapStartTimes(startTime?: number): void {
    const ts = startTime ?? Date.now() / 1000;
    for (const d of this.timings.values()) {
      if (!d.finish_recorded && !d.best_lap_locked) {
        d.lap_start_time = ts;
        d.current_lap_time = 0.0;
      }
    }
  }

  renumberDriver(oldId: number, newId: number, newName?: string): void {
    if (oldId === newId) {
      if (newName) {
        this.driverNames.set(newId, newName);
        if (this.fastest_lap_holder_id === newId) {
          this.fastest_lap_holder_name = newName;
        }
      }
      return;
    }
    const existing = this.timings.get(oldId);
    if (existing) {
      this.timings.delete(oldId);
      this.timings.set(newId, existing);
    }
    const prevName = newName ?? this.driverNames.get(oldId);
    this.driverNames.delete(oldId);
    if (prevName) {
      this.driverNames.set(newId, prevName);
    }
    if (this.fastest_lap_holder_id === oldId) {
      this.fastest_lap_holder_id = newId;
      if (prevName) {
        this.fastest_lap_holder_name = prevName;
      }
    }
  }

  reset(): void {
    this.timings.clear();
    this.driverNames.clear();
    this.overall_fastest_lap = Number.POSITIVE_INFINITY;
    this.fastest_lap_holder_id = null;
    this.fastest_lap_holder_name = "";
  }

  resetDriver(driverId: number): void {
    this.timings.delete(driverId);
    this.driverNames.delete(driverId);
    if (this.fastest_lap_holder_id === driverId) {
      this.recomputeOverallFastest();
    }
  }
}
