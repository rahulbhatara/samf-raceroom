import type { FlagsState, RaceFlagType } from "../types/race";

export interface ResolvedFlagInfo {
  type: RaceFlagType;
  active: boolean;
  label: string;
  subtext: string;
  sectorsText: string;
  activeSectors: number[];
  color: string;
}

export interface ResolveFlagOptions {
  blueFlagActive?: boolean;
  blueFlagText?: string;
  blackFlagActive?: boolean;
  blackFlagText?: string;
  mode?: "race" | "qualifying" | "endurance" | "sprint";
}

const DEFAULT_CLEAR_FLAG: ResolvedFlagInfo = {
  type: "none",
  active: false,
  label: "TRACK CLEAR",
  subtext: "No flag displayed",
  sectorsText: "",
  activeSectors: [],
  color: "#22c55e",
};

/**
 * Single source of truth for resolving active race flags and their priority hierarchy.
 * Priority (FIA standard):
 * Red Flag > SC Ending > Safety Car > Yellow Flag (Sectors) > Blue/Black > Formation Lap > Green Flag > Checkered Flag > Clear/None
 */
export function resolveActiveFlag(
  flags?: Partial<FlagsState> | null,
  options: ResolveFlagOptions = {}
): ResolvedFlagInfo {
  if (!flags) {
    return DEFAULT_CLEAR_FLAG;
  }

  // 1. Red Flag (Session Suspended)
  if (flags.red_flag) {
    return {
      type: "red",
      active: true,
      label: "RED FLAG",
      subtext: "SESSION SUSPENDED",
      sectorsText: "",
      activeSectors: [],
      color: "#ef4444",
    };
  }

  // 2. Safety Car Ending (Prepare for Restart)
  if (flags.sc_ending) {
    return {
      type: "sc_ending",
      active: true,
      label: "SC ENDING",
      subtext: "SC ENDING IN THIS LAP",
      sectorsText: "",
      activeSectors: [],
      color: "#fb923c",
    };
  }

  // 3. Safety Car / VSC
  if (flags.safety_car || (flags as any).vsc) {
    return {
      type: "sc",
      active: true,
      label: (flags as any).vsc ? "VSC" : "SAFETY CAR",
      subtext: (flags as any).vsc ? "VIRTUAL SAFETY CAR DEPLOYED" : "Full Course Caution",
      sectorsText: "",
      activeSectors: [],
      color: "#f59e0b",
    };
  }

  // 4. Yellow Flag / Active Sectors (Caution)
  const hasYellow = Boolean(
    flags.yellow_flag || flags.sector_1 || flags.sector_2 || flags.sector_3
  );
  if (hasYellow) {
    const activeSectors: number[] = [];
    if (flags.sector_1) activeSectors.push(1);
    if (flags.sector_2) activeSectors.push(2);
    if (flags.sector_3) activeSectors.push(3);

    const sectorsLabel =
      activeSectors.length > 0
        ? `YELLOW ${activeSectors.map((s) => `S${s}`).join(" ")}`
        : "YELLOW FLAG";

    const sectorsText =
      activeSectors.length > 0
        ? `SECTOR ${activeSectors.join(" & ")}`
        : "TRACK HAZARD";

    return {
      type: "yellow",
      active: true,
      label: sectorsLabel,
      subtext: sectorsText,
      sectorsText,
      activeSectors,
      color: "#facc15",
    };
  }

  // 5. Blue Flag (Never globally in endurance mode)
  if (options.blueFlagActive && options.mode !== "endurance") {
    return {
      type: "blue",
      active: true,
      label: options.blueFlagText ? `BLUE FLAG ${options.blueFlagText}` : "BLUE FLAG",
      subtext: "Give way to faster car",
      sectorsText: "",
      activeSectors: [],
      color: "#2563eb",
    };
  }

  // 6. Black Flag / DSQ
  if (options.blackFlagActive) {
    return {
      type: "black",
      active: true,
      label: options.blackFlagText ? `BLACK FLAG ${options.blackFlagText}` : "BLACK FLAG - DSQ",
      subtext: "Report to pit lane - DISQUALIFIED",
      sectorsText: "",
      activeSectors: [],
      color: "#27272a",
    };
  }

  // 7. Formation Lap
  if (flags.formation_lap) {
    return {
      type: "formation",
      active: true,
      label: "FORMATION LAP",
      subtext: "PLEASE WAIT",
      sectorsText: "",
      activeSectors: [],
      color: "#27272a",
    };
  }

  // 8. Green Flag (Track Clear)
  if (flags.green) {
    return {
      type: "green",
      active: true,
      label: "GREEN FLAG",
      subtext: "TRACK CLEAR",
      sectorsText: "",
      activeSectors: [],
      color: "#22c55e",
    };
  }

  // 9. Checkered / Chequered Flag (Finish)
  if (flags.checkered_flag || flags.chequered) {
    return {
      type: "checkered",
      active: true,
      label: "CHECKERED FLAG",
      subtext: "SESSION ENDED",
      sectorsText: "",
      activeSectors: [],
      color: "#27272a",
    };
  }

  // 10. Default / None
  return DEFAULT_CLEAR_FLAG;
}
