import {
  createDefaultFlags,
  type Driver,
  type DriverTelemetry,
  type Flags,
  type TrackDefinition,
  type YellowAlert,
} from "../models/index.js";
import { config } from "./config.js";

export function canonicalCarClass(className: string | null | undefined): string {
  if (!className) {
    return "";
  }
  const norm = className
    .trim()
    .toUpperCase()
    .replaceAll(" ", "")
    .replaceAll("_", "")
    .replaceAll("-", "");
  if (norm.includes("HYPER") || norm === "HY") return "HYPERCAR";
  if (norm.includes("GTPRO") || norm.includes("GTE")) return "GT PRO";
  if (norm.includes("GT4")) return "GT4";
  if (norm.includes("GT3") || norm.includes("LMGT3")) return "LMGT3";
  if (norm.includes("LMP2") || norm === "P2") return "LMP2";
  return norm;
}

export function normalizeClassDisplay(className: string | null | undefined): string {
  const cClass = (className || "Hypercar").trim().toUpperCase();
  const norm = cClass.replaceAll(" ", "").replaceAll("_", "").replaceAll("-", "");
  return norm === "GTPRO" || norm === "GTE" ? "GT PRO" : cClass;
}

export function getYellowSectors(flags: Flags): Set<number> {
  const sectors = new Set<number>();
  if (flags.sector_1) sectors.add(1);
  if (flags.sector_2) sectors.add(2);
  if (flags.sector_3) sectors.add(3);
  if (flags.yellow_flag && sectors.size === 0) {
    sectors.add(1);
    sectors.add(2);
    sectors.add(3);
  }
  return sectors;
}

interface ActiveHazard {
  driver_id: number;
  sector: number;
  timestamp: number;
}

type SectorFlagAttr = "sector_1" | "sector_2" | "sector_3";

const SECTOR_FLAG_ATTRS: Record<number, SectorFlagAttr> = {
  1: "sector_1",
  2: "sector_2",
  3: "sector_3",
};

function circularDiff(a: number, b: number, length: number): number {
  return (((a - b) % length) + length) % length;
}

export class FlagManager {
  flags: Flags = createDefaultFlags();
  safety_car_end_time = 0.0;
  green_flag_end_time = 0.0;
  yellow_alerts: YellowAlert[] = [];
  private activeHazards = new Map<number, ActiveHazard>();
  private logCb: (msg: string) => void = () => {};

  setLogger(logCb: (msg: string) => void): void {
    this.logCb = logCb;
  }

  reset(): void {
    this.flags = createDefaultFlags();
    this.safety_car_end_time = 0.0;
    this.green_flag_end_time = 0.0;
    this.yellow_alerts = [];
    this.activeHazards.clear();
  }

  clearHazards(): void {
    this.activeHazards.clear();
  }

  clearYellowFlags(): void {
    this.flags.yellow_flag = false;
    this.flags.sector_1 = false;
    this.flags.sector_2 = false;
    this.flags.sector_3 = false;
    this.activeHazards.clear();
  }

  cleanExpiredYellowAlerts(now: number): void {
    this.yellow_alerts = this.yellow_alerts.filter(
      (a) => now - a.timestamp <= config.YELLOW_ALERT_TIMEOUT_SECS,
    );
  }

  isHazard(driverId: number): boolean {
    return this.activeHazards.has(driverId);
  }

  monitorFlags(
    now: number,
    activePenaltyEndTime: number,
    trackDef: TrackDefinition | null,
    drivers: Map<number, Driver>,
    driversTelemetry: Map<number, DriverTelemetry>,
    enduranceClassMap: Map<number, string> | null = null,
  ): [boolean, boolean] {
    let changed = false;
    let penaltyExpired = false;

    if (this.flags.safety_car && this.safety_car_end_time > 0.0 && now > this.safety_car_end_time) {
      this.flags.safety_car = false;
      this.flags.sc_ending = false;
      this.flags.green = true;
      this.green_flag_end_time = now + config.GREEN_FLAG_DURATION;
      this.safety_car_end_time = 0.0;
      changed = true;
    }

    if (this.green_flag_end_time > 0.0 && now > this.green_flag_end_time) {
      this.green_flag_end_time = 0.0;
      this.flags.green = false;
      changed = true;
    }

    if (activePenaltyEndTime > 0.0 && now > activePenaltyEndTime) {
      penaltyExpired = true;
      changed = true;
    }

    if (this.monitorAutoBlueFlags(trackDef, drivers, driversTelemetry, enduranceClassMap)) {
      changed = true;
    }

    return [changed, penaltyExpired];
  }

  monitorAutoBlueFlags(
    trackDef: TrackDefinition | null,
    drivers: Map<number, Driver>,
    driversTelemetry: Map<number, DriverTelemetry>,
    enduranceClassMap: Map<number, string> | null = null,
  ): boolean {
    let changed = false;
    const trackLength = trackDef ? trackDef.total_length_m : 0.0;
    const hasTrackDist = trackLength > 0.0;

    const canon = new Map<number, string>();
    const maxLapPerClass = new Map<string, number>();

    if (enduranceClassMap !== null) {
      for (const [did, telem] of driversTelemetry.entries()) {
        const c = canonicalCarClass(enduranceClassMap.get(did));
        canon.set(did, c);
        if (c && telem.current_lap > (maxLapPerClass.get(c) ?? -1)) {
          maxLapPerClass.set(c, telem.current_lap);
        }
      }
    } else {
      let maxLap = 0;
      for (const telem of driversTelemetry.values()) {
        if (telem.current_lap > maxLap) maxLap = telem.current_lap;
      }
      maxLapPerClass.set("", maxLap);
    }

    const sameBlueGroup = (targetId: number, reqId: number): boolean => {
      if (enduranceClassMap === null) return true;
      const tc = canon.get(targetId);
      return Boolean(tc && tc === canon.get(reqId));
    };

    const toFlag: Array<[number, number]> = [];
    const toClear: number[] = [];

    for (const [targetId, targetTelem] of driversTelemetry.entries()) {
      const targetLap = targetTelem.current_lap;
      const isFlagged = targetTelem.has_blue_flag;
      const requesterId = targetTelem.blue_flag_requester;

      if (!isFlagged) {
        const classKey = enduranceClassMap !== null ? (canon.get(targetId) ?? "") : "";
        if (targetLap >= (maxLapPerClass.get(classKey) ?? 0)) {
          continue;
        }
      }

      let shouldHoldFlag = false;
      let flaggedBy: number | null = requesterId;

      if (isFlagged && requesterId !== null) {
        const reqTelem = driversTelemetry.get(requesterId);
        if (reqTelem && reqTelem.current_lap > targetLap && sameBlueGroup(targetId, requesterId)) {
          shouldHoldFlag = this.checkBlueFlagProximity(
            targetTelem,
            reqTelem,
            hasTrackDist,
            trackLength,
          );
        }
      }

      if (!shouldHoldFlag) {
        for (const [reqId, reqTelem] of driversTelemetry.entries()) {
          if (reqId === targetId || reqTelem.current_lap <= targetLap || !sameBlueGroup(targetId, reqId)) {
            continue;
          }
          const dist = hasTrackDist
            ? circularDiff(targetTelem.track_dist, reqTelem.track_dist, trackLength)
            : Math.hypot(targetTelem.pos_x - reqTelem.pos_x, targetTelem.pos_y - reqTelem.pos_y);
          const minThreshold = hasTrackDist ? 0.0 : 0.1;
          if (dist > minThreshold && dist < config.BLUE_FLAG_GAP_AHEAD_HYSTERESIS_MIN) {
            shouldHoldFlag = true;
            flaggedBy = reqId;
            break;
          }
        }
      }

      if (shouldHoldFlag && !isFlagged) {
        toFlag.push([targetId, flaggedBy ?? 0]);
      } else if (!shouldHoldFlag && isFlagged) {
        toClear.push(targetId);
      }
    }

    for (const [tId, rId] of toFlag) {
      const drv = drivers.get(tId);
      if (drv) {
        drv.blue_flag = true;
        changed = true;
      }
      const telem = driversTelemetry.get(tId);
      if (telem) {
        telem.has_blue_flag = true;
        telem.blue_flag_requester = rId;
      }
      this.logCb(
        `BLUE FLAG ON: #${tId} ${drv?.name ?? `#${tId}`} -> approached by #${rId} ${drivers.get(rId)?.name ?? `#${rId}`} (AUTO)`,
      );
    }

    for (const tId of toClear) {
      const drv = drivers.get(tId);
      if (drv) {
        drv.blue_flag = false;
        changed = true;
      }
      const telem = driversTelemetry.get(tId);
      if (telem) {
        telem.has_blue_flag = false;
        telem.blue_flag_requester = null;
      }
      this.logCb(`BLUE FLAG OFF: #${tId} ${drv?.name ?? ""} (AUTO CLEARED)`);
    }

    return changed;
  }

  private checkBlueFlagProximity(
    targetTelem: DriverTelemetry,
    reqTelem: DriverTelemetry,
    hasTrackDist: boolean,
    trackLength: number,
  ): boolean {
    if (hasTrackDist) {
      const gapAhead = circularDiff(targetTelem.track_dist, reqTelem.track_dist, trackLength);
      if (gapAhead < trackLength * 0.5) {
        return gapAhead < config.BLUE_FLAG_GAP_AHEAD_HYSTERESIS_MAX;
      }
      const gapBehind = circularDiff(reqTelem.track_dist, targetTelem.track_dist, trackLength);
      return gapBehind < config.BLUE_FLAG_GAP_BEHIND_HYSTERESIS;
    }
    return (
      Math.hypot(targetTelem.pos_x - reqTelem.pos_x, targetTelem.pos_y - reqTelem.pos_y) <
      config.BLUE_FLAG_GAP_AHEAD_HYSTERESIS_MAX
    );
  }

  monitorAutoYellowFlags(
    now: number,
    drivers: Map<number, Driver>,
    driversTelemetry: Map<number, DriverTelemetry>,
  ): boolean {
    if (this.activeHazards.size === 0) {
      return false;
    }

    const clearedHazards: number[] = [];
    for (const [driverId, hazard] of this.activeHazards.entries()) {
      // driverId <= 0 represents manual race-control hazards (keyed per sector as -1, -2, -3).
      if (driverId <= 0) continue;
      const driver = drivers.get(driverId);
      const telem = driversTelemetry.get(driverId);
      const expired =
        config.YELLOW_FLAG_TIMEOUT_SECS > 0.0 &&
        now - hazard.timestamp > config.YELLOW_FLAG_TIMEOUT_SECS;
      if (
        !driver ||
        !telem ||
        telem.in_pit ||
        (telem.engine && telem.speed_mps >= config.HAZARD_MIN_SPEED_MPS) ||
        expired
      ) {
        clearedHazards.push(driverId);
      }
    }

    if (clearedHazards.length === 0) {
      return false;
    }

    for (const dId of clearedHazards) {
      const hazard = this.activeHazards.get(dId);
      this.activeHazards.delete(dId);
      if (hazard) {
        this.logCb(`AUTO GREEN: Hazard by Driver #${dId} in S${hazard.sector} cleared.`);
      }
    }

    const activeSectors = new Set<number>();
    for (const h of this.activeHazards.values()) {
      activeSectors.add(h.sector);
    }

    let flagChanged = false;
    for (let i = 1; i <= 3; i++) {
      const attr = SECTOR_FLAG_ATTRS[i]!;
      if (this.flags[attr] && !activeSectors.has(i)) {
        this.flags[attr] = false;
        this.logCb(`AUTO GREEN: Sector ${i} is clear.`);
        flagChanged = true;
      }
    }

    if (flagChanged && !(this.flags.sector_1 || this.flags.sector_2 || this.flags.sector_3)) {
      this.flags.yellow_flag = false;
      this.logCb("AUTO GREEN: Track is clear (Green Flag).");
    }

    return flagChanged;
  }

  applyManualYellow(sector: number, now: number): boolean {
    const attr = SECTOR_FLAG_ATTRS[sector];
    if (!attr) return false;
    const turnedOn = !this.flags[attr];
    this.flags[attr] = true;
    this.flags.yellow_flag = true;
    this.yellow_alerts.push({
      sector,
      reason: "manual",
      driver_id: 0,
      driver_name: "Race Control",
      timestamp: now,
    });
    this.activeHazards.set(-sector, { driver_id: -sector, sector, timestamp: now });
    return turnedOn;
  }

  clearManualYellow(sector: number): void {
    this.activeHazards.delete(-sector);
    for (const h of this.activeHazards.values()) {
      if (h.sector === sector) return;
    }
    const attr = SECTOR_FLAG_ATTRS[sector];
    if (attr && this.flags[attr]) {
      this.flags[attr] = false;
    }
  }

  applyAutoYellow(
    sector: number,
    reason: string,
    driverId: number,
    driverName: string,
    now: number,
  ): boolean {
    const attr = SECTOR_FLAG_ATTRS[sector];
    if (!attr) return false;

    const existing = this.activeHazards.get(driverId);
    if (existing) {
      existing.timestamp = now;
      existing.sector = sector;
    } else {
      this.activeHazards.set(driverId, { driver_id: driverId, sector, timestamp: now });
    }

    if (!this.flags[attr]) {
      this.flags[attr] = true;
      this.flags.yellow_flag = true;
      this.logCb(`AUTO YELLOW S${sector}: ${reason} - Driver #${driverId}`);
      this.yellow_alerts.push({
        sector,
        reason,
        driver_id: driverId,
        driver_name: driverName,
        timestamp: now,
      });
      return true;
    }

    return false;
  }
}
