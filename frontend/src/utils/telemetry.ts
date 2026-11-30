export interface SortableDriverEntry {
  driverNumber: number;
  gridPosition: number;
  currentLap: number;
  dRaceM: number;
  isFinished: boolean;
  finishOrderIdx: number | null;
  bestLap: number | null;
  lastLapRecordedAt?: number;
}

export interface GapComputableDriver extends SortableDriverEntry {
  speedMps: number;
  gapToLeader: number;
  interval: number;
  lapsBehindLeader: number;
  lapsBehindPrev: number;
  timeDiffMs?: number;
}

export interface ComputedGap {
  gapToLeader: number;
  interval: number;
  lapsBehindLeader: number;
  lapsBehindPrev: number;
}

const SAFE_HTTP_PROTOCOLS = new Set(["http:", "https:"]);

/**
 * Validates user- or server-provided image URLs to prevent unsafe schemes (javascript:, data:text/html, etc.).
 * Allows http(s) URLs, single-leading-slash relative paths, and optionally blob: URLs for local upload previews.
 */
export function sanitizeImageUrl(
  raw?: string | null,
  options: { allowBlob?: boolean } = {}
): string {
  if (!raw || typeof raw !== "string") return "";
  const trimmed = raw.trim();
  if (!trimmed) return "";

  // Relative path on same origin (reject protocol-relative "//...")
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return trimmed;
  }

  if (options.allowBlob && trimmed.startsWith("blob:")) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    if (SAFE_HTTP_PROTOCOLS.has(parsed.protocol)) {
      return trimmed;
    }
  } catch {
    // Reject malformed URLs
  }

  return "";
}

export function mpsToKmh(mps: number | null | undefined): number {
  if (mps == null || !Number.isFinite(mps) || mps <= 0) return 0;
  return Math.round(mps * 3.6);
}

export function mpsToMph(mps: number | null | undefined): number {
  if (mps == null || !Number.isFinite(mps) || mps <= 0) return 0;
  return Math.round(mps * 2.23694);
}

/**
 * Converts FiveM normalized RPM (0.0–1.0) or raw RPM (>1.5) to display RPM, rejecting -1/NaN sentinels.
 */
export function normalizeRpm(raw: number | null | undefined, maxRpm = 12000): number {
  if (raw == null || !Number.isFinite(raw) || raw < 0) return 0;
  if (raw <= 1.5) {
    return Math.min(maxRpm, Math.max(0, Math.round(raw * maxRpm)));
  }
  return Math.min(maxRpm, Math.max(0, Math.round(raw)));
}

/**
 * Filters backend unknown-gear sentinel (-99) while preserving Reverse (-1), Neutral (0), and forward gears.
 */
export function normalizeGear(raw: number | null | undefined): number | null {
  if (raw == null || !Number.isFinite(raw) || raw <= -50) return null;
  return Math.round(raw);
}

function normalizedGridPos(gridPosition: number): number {
  return gridPosition > 0 ? gridPosition : 9999;
}

/**
 * Authoritative client-side standings sort matching backend RaceControl rules for Qualifying and Sprint.
 */
export function sortNonEnduranceDrivers<T extends SortableDriverEntry>(
  entries: readonly T[],
  sessionMode: string
): T[] {
  const copy = [...entries];

  if (sessionMode === "qualifying") {
    copy.sort((a, b) => {
      const ba = a.bestLap !== null && a.bestLap > 0 ? a.bestLap : Number.POSITIVE_INFINITY;
      const bb = b.bestLap !== null && b.bestLap > 0 ? b.bestLap : Number.POSITIVE_INFINITY;
      if (ba !== bb) return ba - bb;

      if (Number.isFinite(ba)) {
        const la = a.lastLapRecordedAt && a.lastLapRecordedAt > 0 ? a.lastLapRecordedAt : Number.POSITIVE_INFINITY;
        const lb = b.lastLapRecordedAt && b.lastLapRecordedAt > 0 ? b.lastLapRecordedAt : Number.POSITIVE_INFINITY;
        if (la !== lb) return la - lb;
      }

      const ga = normalizedGridPos(a.gridPosition);
      const gb = normalizedGridPos(b.gridPosition);
      return ga !== gb ? ga - gb : a.driverNumber - b.driverNumber;
    });
    return copy;
  }

  const hasLiveProgress = copy.some(
    (d) => d.currentLap > 0 || d.dRaceM > 0 || d.isFinished
  );

  if (!hasLiveProgress) {
    copy.sort((a, b) => {
      const ga = normalizedGridPos(a.gridPosition);
      const gb = normalizedGridPos(b.gridPosition);
      return ga !== gb ? ga - gb : a.driverNumber - b.driverNumber;
    });
    return copy;
  }

  copy.sort((a, b) => {
    if (a.currentLap !== b.currentLap) return b.currentLap - a.currentLap;
    const fa = a.isFinished ? (a.finishOrderIdx ?? 999999) : 999999;
    const fb = b.isFinished ? (b.finishOrderIdx ?? 999999) : 999999;
    if (fa !== fb) return fa - fb;
    if (a.dRaceM !== b.dRaceM) return b.dRaceM - a.dRaceM;
    const ga = normalizedGridPos(a.gridPosition);
    const gb = normalizedGridPos(b.gridPosition);
    return ga !== gb ? ga - gb : a.driverNumber - b.driverNumber;
  });

  return copy;
}

/**
 * Computes consistent gap-to-leader and interval-to-car-ahead for sorted non-endurance standings.
 */
export function computeStandingGaps<T extends GapComputableDriver>(
  sorted: readonly T[],
  sessionMode: string
): ComputedGap[] {
  if (sorted.length === 0) return [];

  if (sessionMode === "qualifying") {
    const poleLap = sorted[0].bestLap && sorted[0].bestLap > 0 ? sorted[0].bestLap : null;
    let prevLap = poleLap;
    return sorted.map((entry, idx) => {
      if (idx === 0 || !entry.bestLap || entry.bestLap <= 0 || poleLap === null) {
        if (entry.bestLap && entry.bestLap > 0) prevLap = entry.bestLap;
        return { gapToLeader: 0, interval: 0, lapsBehindLeader: 0, lapsBehindPrev: 0 };
      }
      const gap = Math.max(0, Math.round((entry.bestLap - poleLap) * 1000) / 1000);
      const interval = Math.max(0, Math.round((entry.bestLap - (prevLap ?? poleLap)) * 1000) / 1000);
      prevLap = entry.bestLap;
      return { gapToLeader: gap, interval, lapsBehindLeader: 0, lapsBehindPrev: 0 };
    });
  }

  const leader = sorted[0];
  return sorted.map((entry, idx) => {
    if (idx === 0) {
      return { gapToLeader: 0, interval: 0, lapsBehindLeader: 0, lapsBehindPrev: 0 };
    }

    const prev = sorted[idx - 1];
    const lapsBehindLeader = Math.max(
      entry.lapsBehindLeader || 0,
      Math.max(0, leader.currentLap - entry.currentLap)
    );
    const lapsBehindPrev = Math.max(
      entry.lapsBehindPrev || 0,
      Math.max(0, prev.currentLap - entry.currentLap)
    );

    if (lapsBehindLeader >= 1) {
      return {
        gapToLeader: lapsBehindLeader,
        interval: lapsBehindPrev,
        lapsBehindLeader,
        lapsBehindPrev,
      };
    }

    const refSpeed = Math.max(entry.speedMps || 0, leader.speedMps || 0, 15);
    const refPrevSpeed = Math.max(entry.speedMps || 0, prev.speedMps || 0, 15);

    const gapToLeader =
      entry.gapToLeader > 0
        ? entry.gapToLeader
        : entry.timeDiffMs && entry.timeDiffMs > 0
          ? Math.round(entry.timeDiffMs) / 1000
          : leader.dRaceM > entry.dRaceM
            ? Math.round(((leader.dRaceM - entry.dRaceM) / refSpeed) * 1000) / 1000
            : 0;

    const interval =
      entry.interval > 0
        ? entry.interval
        : prev.dRaceM > entry.dRaceM
          ? Math.round(((prev.dRaceM - entry.dRaceM) / refPrevSpeed) * 1000) / 1000
          : 0;

    return { gapToLeader, interval, lapsBehindLeader: 0, lapsBehindPrev: 0 };
  });
}

const WEC_CLASS_TAGS = ["[HYPERCAR]", "[GT PRO]", "[GTPRO]", "[LMGT3]", "[LMP2]", "[GT4]"];

export interface RosterDriverLike {
  number: number;
  name: string;
  team: string;
  color: string;
  grid_position: number;
  total_penalty_seconds: number;
  penalty_log: any[];
  blue_flag: boolean;
  black_flag: boolean;
  give_back_warning: boolean;
  photo_url?: string;
}

/**
 * Filters the driver roster by session mode (WEC Endurance vs Sprint/Qualifying)
 * and merges any live endurance cars not yet present in the drivers array.
 */
export function filterRosterByMode<T extends RosterDriverLike>(
  drivers: readonly T[],
  sessionMode: string,
  enduranceCars?: readonly any[] | null
): T[] {
  const cars = Array.isArray(enduranceCars) ? enduranceCars : [];
  const enduranceCarNums = new Set(cars.map((c) => c.car_number));

  const isWecDriver = (d: T): boolean => {
    const team = d.team || "";
    return enduranceCarNums.has(d.number) || WEC_CLASS_TAGS.some((tag) => team.includes(tag));
  };

  if (sessionMode === "endurance") {
    const wecFromDrivers = drivers.filter(isWecDriver);
    const existingNums = new Set(wecFromDrivers.map((d) => d.number));
    const missingWecCars: T[] = cars
      .filter((c) => !existingNums.has(c.car_number))
      .map(
        (c) =>
          ({
            number: c.car_number,
            name: c.active_driver || (c.roster && c.roster[0]) || `Car #${c.car_number}`,
            team: c.car_class ? `${c.team_name} [${c.car_class}]` : c.team_name || "",
            color: c.color || "#E10600",
            grid_position: c.grid_position || c.class_position || 1,
            total_penalty_seconds: c.penalty_seconds || 0,
            penalty_log: [],
            blue_flag: Boolean(c.has_blue_flag),
            black_flag: false,
            give_back_warning: false,
          }) as unknown as T
      );
    return [...wecFromDrivers, ...missingWecCars];
  }

  return drivers.filter((d) => !isWecDriver(d));
}

