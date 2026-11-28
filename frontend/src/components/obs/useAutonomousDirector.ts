import { useState, useEffect, useRef, useMemo } from "react";
import type {
  TowerDriverEntry,
  BattleDriver,
  PitStopData,
  DriverSwapData,
  FastestLapPopupData,
  CarPosRow,
  DirectorParams,
  PitCardData,
  LowerThirdEventData,
  StewardsBannerData,
  GridCarEntry,
} from "./obsTypes";
import { formatLapTime, splitDriverName } from "../../utils/formatters";
import { getTeamLogo } from "../../config/cdn";

export type {
  CarPosRow,
  DirectorParams,
  PitCardData,
  LowerThirdEventData,
  StewardsBannerData,
  GridCarEntry,
};

export interface AutonomousDirectorState {
  isP1Active: boolean;
  p1Data: {
    flags: any;
    seqStartTime: number;
    activePenalty: any;
    fastestLap: any;
    stewardsBanner?: StewardsBannerData | null;
  } | null;

  isP2Active: boolean;
  pitStopData: PitStopData | null;
  activeInPitCars: PitCardData[];

  isP3Active: boolean;
  driverSwapData: DriverSwapData | null;

  isP4Active: boolean;
  fastestLapPopupData: FastestLapPopupData | null;

  lowerThirdEventData: LowerThirdEventData | null;
  isBottomGraphicActive: boolean;

  isP5Active: boolean;
  battleData: {
    leader: BattleDriver;
    chaser: BattleDriver;
    gapSeconds: number;
    battleTitle?: string;
  } | null;

  cockpitFocusDriver: TowerDriverEntry | null;
  isManualOverride: boolean;
  directorStatus: string;
  activePriorityLevel: "P1" | "P2" | "P3" | "P4" | "P5" | "P6";

  isGridActive: boolean;
  gridCars: GridCarEntry[];
}

// Battle tuning — single source of truth.
const BATTLE_TRIGGER_GAP = 1.2;
const BATTLE_SUSTAIN_GAP = 1.5;
const BATTLE_DURATION_MS = 20000;
const BATTLE_COOLDOWN_MS = 15000;
const BATTLE_SCAN_DEPTH = 8;
const EVENT_TTL_MS = 8000;
const PIT_HOLD_MS = 5000;

const P1_HOLD_MS = 20000;
const REST_HOLD_MS = 15000;

interface ActiveBattleSession {
  key: string;
  leaderNumber: number;
  chaserNumber: number;
  startTime: number;
}

interface PitEntryRecord {
  startTime: number;
  isCompleted: boolean;
  completedAt?: number;
  duration?: number;
}

function computeBattleTitle(leader: TowerDriverEntry, chaser: TowerDriverEntry): string {
  if (leader.carClass && leader.carClass === chaser.carClass) {
    if (leader.position === 1) return "BATTLE FOR THE LEAD";
    return `BATTLE FOR ${leader.carClass} LEAD`;
  }
  if (leader.position === 1) return "BATTLE FOR THE LEAD";
  return `BATTLE FOR P${leader.position}`;
}

function buildBattleEntry(
  leader: TowerDriverEntry,
  chaser: BattleDriver extends never ? never : TowerDriverEntry,
  posFrame: CarPosRow[],
  unit: "km/h" | "mph"
) {
  const mult = unit === "mph" ? 2.23694 : 3.6;
  const p1 = posFrame.find((p) => p.number === leader.number);
  const p2 = posFrame.find((p) => p.number === chaser.number);
  const p1Names = splitDriverName(leader.name);
  const p2Names = splitDriverName(chaser.name);
  return {
    leader: {
      number: leader.number,
      name: leader.name,
      firstName: p1Names.firstName,
      lastName: p1Names.lastName,
      team: leader.team,
      teamLogoUrl: getTeamLogo(leader.team),
      color: leader.color,
      speed: Math.round((p1?.speed ?? 0) * mult),
      gap: 0,
      carClass: leader.carClass,
    },
    chaser: {
      number: chaser.number,
      name: chaser.name,
      firstName: p2Names.firstName,
      lastName: p2Names.lastName,
      team: chaser.team,
      teamLogoUrl: getTeamLogo(chaser.team),
      color: chaser.color,
      speed: Math.round((p2?.speed ?? 0) * mult),
      gap: chaser.interval,
      carClass: chaser.carClass,
    },
    gapSeconds: chaser.interval,
    battleTitle: computeBattleTitle(leader, chaser),
  };
}

export function useAutonomousDirector(
  towerDrivers: TowerDriverEntry[],
  raceState: any,
  posFrame: CarPosRow[],
  params: DirectorParams
): AutonomousDirectorState {
  const [tick, setTick] = useState(0);

  // 1. Manual focus: URL param wins, then server broadcast_focus.
  const serverFocus = raceState?.broadcast_focus ?? raceState?.focus ?? null;
  const effectiveFocus =
    params.focus !== null && params.focus !== undefined && params.focus > 0
      ? params.focus
      : serverFocus !== null && serverFocus !== undefined && serverFocus > 0
        ? serverFocus
        : null;

  const isManualOverride = Boolean(effectiveFocus);
  const directorStatus = isManualOverride
    ? `MANUAL OVERRIDE (Car #${effectiveFocus})`
    : "AUTO DIRECTOR (Active)";

  // ─── P6: COCKPIT FOCUS ROTATION ─────────────────────────────────
  const [rotationIndex, setRotationIndex] = useState(0);
  const stageStartTimeRef = useRef(Date.now());
  const prevEffectiveFocusRef = useRef<number | null>(effectiveFocus);

  useEffect(() => {
    if (prevEffectiveFocusRef.current !== null && effectiveFocus === null) {
      setRotationIndex(0);
      stageStartTimeRef.current = Date.now();
    }
    prevEffectiveFocusRef.current = effectiveFocus;
  }, [effectiveFocus]);

  const rotationRoster = useMemo<TowerDriverEntry[]>(() => {
    if (towerDrivers.length === 0) return [];
    const roster: TowerDriverEntry[] = [];
    const added = new Set<number>();
    for (let i = 0; i < Math.min(3, towerDrivers.length); i++) {
      const d = towerDrivers[i];
      if (d) {
        roster.push(d);
        added.add(d.number);
      }
    }
    if (raceState?.session_mode === "endurance" && raceState?.endurance_state?.class_leaders) {
      const leadersObj = raceState.endurance_state.class_leaders;
      for (const className of Object.keys(leadersObj)) {
        const carNum = leadersObj[className];
        if (carNum && !added.has(carNum)) {
          const cls = towerDrivers.find((d) => d.number === carNum);
          if (cls) {
            roster.push(cls);
            added.add(cls.number);
          }
        }
      }
    }
    return roster.length > 0 ? roster : towerDrivers.slice(0, 1);
  }, [towerDrivers, raceState?.session_mode, raceState?.endurance_state?.class_leaders]);

  useEffect(() => {
    const timer = setInterval(() => {
      setTick((t) => (t + 1) % 100000);
    }, 100);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (isManualOverride || rotationRoster.length <= 1) return;
    const currentIndex = rotationIndex % rotationRoster.length;
    const targetDurationMs = currentIndex === 0 ? P1_HOLD_MS : REST_HOLD_MS;
    const now = Date.now();
    if (now - stageStartTimeRef.current >= targetDurationMs) {
      setRotationIndex((prev) => (prev + 1) % rotationRoster.length);
      stageStartTimeRef.current = now;
    }
  }, [tick, isManualOverride, rotationRoster.length, rotationIndex, rotationRoster]);

  const cockpitFocusDriver = useMemo<TowerDriverEntry | null>(() => {
    if (towerDrivers.length === 0) return null;
    if (isManualOverride && effectiveFocus) {
      const matched = towerDrivers.find((d) => d.number === effectiveFocus);
      if (matched) return matched;
      return {
        number: effectiveFocus,
        name: `CAR #${effectiveFocus}`,
        team: "OVERRIDE",
        color: "#E10600",
        position: 1,
        gap: 0,
        interval: 0,
        lastLap: 0,
        bestLap: null,
        inPit: false,
        posChange: 0,
      };
    }
    if (rotationRoster.length === 0) return towerDrivers[0] || null;
    const safeIndex = rotationIndex % rotationRoster.length;
    return rotationRoster[safeIndex] || towerDrivers[0] || null;
  }, [towerDrivers, isManualOverride, effectiveFocus, rotationRoster, rotationIndex]);

  // ─── P2: PIT DETECTION (effect + state, no memo side-effects) ───
  const [pitRecords, setPitRecords] = useState<Map<number, PitEntryRecord>>(new Map());
  const inPitKey = useMemo(() => {
    const s = new Set<number>();
    towerDrivers.forEach((d) => {
      if (d.inPit) s.add(d.number);
    });
    posFrame.forEach((p) => {
      if (p.in_pit === 1) s.add(p.number);
    });
    return [...s].sort((a, b) => a - b).join(",");
  }, [towerDrivers, posFrame]);

  useEffect(() => {
    const now = Date.now();
    const current = new Set<number>(inPitKey ? inPitKey.split(",").map(Number) : []);
    setPitRecords((prev) => {
      const next = new Map(prev);
      let changed = false;
      current.forEach((num) => {
        if (!next.has(num)) {
          next.set(num, { startTime: now, isCompleted: false });
          changed = true;
        } else {
          const rec = next.get(num)!;
          if (rec.isCompleted) {
            next.set(num, { startTime: now, isCompleted: false });
            changed = true;
          }
        }
      });
      next.forEach((rec, num) => {
        if (!current.has(num) && !rec.isCompleted) {
          next.set(num, {
            ...rec,
            isCompleted: true,
            completedAt: now,
            duration: Math.max(0, (now - rec.startTime) / 1000),
          });
          changed = true;
        }
      });
      next.forEach((rec, num) => {
        if (rec.isCompleted && rec.completedAt && now - rec.completedAt > PIT_HOLD_MS) {
          next.delete(num);
          changed = true;
        }
      });
      return changed ? next : prev;
    });
  }, [inPitKey, tick]);

  const { activeInPitCars, activePitStop } = useMemo(() => {
    const list: PitCardData[] = [];
    for (const [num, record] of pitRecords.entries()) {
      const driver = towerDrivers.find((d) => d.number === num);
      const names = splitDriverName(driver?.name || `CAR ${num}`);
      list.push({
        number: num,
        driverName: driver?.name || `CAR #${num}`,
        lastName: names.lastName || `CAR ${num}`,
        team: driver?.team || "PIT CREW",
        teamLogoUrl: getTeamLogo(driver?.team),
        color: driver?.color || "#E10600",
        carClass: driver?.carClass,
        startTime: record.startTime,
        isCompleted: record.isCompleted,
        completedDuration: record.duration,
      });
    }
    list.sort((a, b) => a.startTime - b.startTime);
    const first = list[0] || null;
    const single: PitStopData | null = first
      ? {
          number: first.number,
          driverName: first.driverName,
          team: first.team,
          color: first.color,
          carClass: first.carClass,
          startTime: first.startTime,
          isCompleted: first.isCompleted,
          completedDuration: first.completedDuration,
        }
      : null;
    return { activeInPitCars: list, activePitStop: single };
  }, [pitRecords, towerDrivers]);

  // ─── P3: LEADER CHANGE (effect + state, no memo side-effects) ───
  const [leaderChangeEvent, setLeaderChangeEvent] = useState<{
    data: LowerThirdEventData;
    expiresAt: number;
  } | null>(null);
  const prevLeaderNumberRef = useRef<number | null>(null);
  const lastLeaderChangeTimeRef = useRef<number>(0);

  useEffect(() => {
    if (towerDrivers.length === 0) return;
    const leader = towerDrivers[0];
    const leaderNum = leader.number;
    const now = Date.now();

    if (
      prevLeaderNumberRef.current !== null &&
      prevLeaderNumberRef.current !== leaderNum &&
      !leader.inPit &&
      now - lastLeaderChangeTimeRef.current >= 3000
    ) {
      const names = splitDriverName(leader.name);
      setLeaderChangeEvent({
        data: {
          number: leader.number,
          firstName: names.firstName,
          lastName: names.lastName,
          team: leader.team,
          teamLogoUrl: getTeamLogo(leader.team),
          color: leader.color || "#c00",
          carClass: leader.carClass,
          eventTag: "NEW RACE LEADER",
          subtext: "CURRENT P1",
        },
        expiresAt: now + EVENT_TTL_MS,
      });
      lastLeaderChangeTimeRef.current = now;
    }
    prevLeaderNumberRef.current = leaderNum;
  }, [towerDrivers]);

  useEffect(() => {
    if (!leaderChangeEvent) return;
    const remaining = leaderChangeEvent.expiresAt - Date.now();
    if (remaining <= 0) {
      setLeaderChangeEvent(null);
      return;
    }
    const timer = setTimeout(() => {
      setLeaderChangeEvent(null);
    }, remaining);
    return () => clearTimeout(timer);
  }, [leaderChangeEvent, tick]);

  // ─── P3: DRIVER SWAP DETECTION (endurance only) ─────────────────
  const [driverSwapState, setDriverSwapState] = useState<{
    swapData: DriverSwapData;
    eventData: LowerThirdEventData;
    expiresAt: number;
  } | null>(null);
  const prevActiveDriversRef = useRef<Map<number, string>>(new Map());

  useEffect(() => {
    if (raceState?.session_mode !== "endurance" || !Array.isArray(raceState?.endurance_state?.cars)) {
      return;
    }
    const now = Date.now();
    for (const car of raceState.endurance_state.cars) {
      const carNum = car.car_number;
      const currentDriver = car.active_driver || "";
      const prevDriver = prevActiveDriversRef.current.get(carNum);
      if (prevDriver && currentDriver && prevDriver !== currentDriver) {
        const driverNames = splitDriverName(currentDriver);
        setDriverSwapState({
          swapData: {
            number: carNum,
            team: car.team_name || "TEAM",
            color: car.color || "#06b6d4",
            carClass: car.car_class,
            outDriver: prevDriver,
            inDriver: currentDriver,
            timestamp: now,
          },
          eventData: {
            number: carNum,
            firstName: driverNames.firstName,
            lastName: driverNames.lastName,
            team: car.team_name || "TEAM",
            teamLogoUrl: getTeamLogo(car.team_name),
            color: car.color || "#06b6d4",
            carClass: car.car_class,
            eventTag: "DRIVER CHANGE",
            subtext: `IN: ${currentDriver} / OUT: ${prevDriver}`,
          },
          expiresAt: now + EVENT_TTL_MS,
        });
      }
      if (currentDriver) {
        prevActiveDriversRef.current.set(carNum, currentDriver);
      }
    }
  }, [raceState?.session_mode, raceState?.endurance_state?.cars]);

  useEffect(() => {
    if (!driverSwapState) return;
    const remaining = driverSwapState.expiresAt - Date.now();
    if (remaining <= 0) {
      setDriverSwapState(null);
      return;
    }
    const timer = setTimeout(() => {
      setDriverSwapState(null);
    }, remaining);
    return () => clearTimeout(timer);
  }, [driverSwapState, tick]);

  // ─── P4: FASTEST LAP DETECTION ──────────────────────────────────
  const [fastestLapState, setFastestLapState] = useState<{
    popupData: FastestLapPopupData;
    eventData: LowerThirdEventData;
    expiresAt: number;
  } | null>(null);
  const prevFastestLapTimeRef = useRef<number | null>(null);

  useEffect(() => {
    const currentBest = raceState?.overall_fastest_lap;
    if (typeof currentBest !== "number" || currentBest <= 0) return;
    const now = Date.now();
    if (prevFastestLapTimeRef.current !== null && currentBest < prevFastestLapTimeRef.current) {
      const holderName = raceState?.fastest_lap_holder || "OVERALL BEST";
      const driver = towerDrivers.find(
        (d) => d.name.toLowerCase() === String(holderName).toLowerCase()
      );
      const lapNames = splitDriverName(holderName);
      setFastestLapState({
        popupData: {
          number: driver?.number || 0,
          driverName: holderName,
          lapTime: formatLapTime(currentBest),
          carClass: driver?.carClass,
          isClassBest: false,
        },
        eventData: {
          number: driver?.number || 0,
          firstName: lapNames.firstName,
          lastName: lapNames.lastName,
          team: driver?.team || "",
          teamLogoUrl: getTeamLogo(driver?.team),
          color: driver?.color || "#9333ea",
          carClass: driver?.carClass,
          eventTag: "FASTEST LAP",
          subtext: formatLapTime(currentBest),
        },
        expiresAt: now + EVENT_TTL_MS,
      });
    }
    prevFastestLapTimeRef.current = currentBest;
  }, [raceState?.overall_fastest_lap, raceState?.fastest_lap_holder, towerDrivers]);

  useEffect(() => {
    if (!fastestLapState) return;
    const remaining = fastestLapState.expiresAt - Date.now();
    if (remaining <= 0) {
      setFastestLapState(null);
      return;
    }
    const timer = setTimeout(() => {
      setFastestLapState(null);
    }, remaining);
    return () => clearTimeout(timer);
  }, [fastestLapState, tick]);

  // ─── PIT EXIT / REJOIN DETECTION ────────────────────────────────
  const [pitExitEvent, setPitExitEvent] = useState<{
    data: LowerThirdEventData;
    expiresAt: number;
  } | null>(null);
  const prevCompletedPitsRef = useRef<Map<number, number>>(new Map());

  useEffect(() => {
    const now = Date.now();
    for (const [num, rec] of pitRecords.entries()) {
      if (rec.isCompleted && rec.completedAt) {
        const lastHandled = prevCompletedPitsRef.current.get(num);
        if (lastHandled !== rec.completedAt) {
          prevCompletedPitsRef.current.set(num, rec.completedAt);
          const driver = towerDrivers.find((d) => d.number === num);
          const names = splitDriverName(driver?.name || `CAR ${num}`);
          const durationSec = rec.duration ?? Math.max(0, (rec.completedAt - rec.startTime) / 1000);
          const posStr = driver ? `P${driver.position}` : "";
          const classStr = driver?.carClass ? ` (${driver.carClass})` : "";
          setPitExitEvent({
            data: {
              number: num,
              firstName: names.firstName,
              lastName: names.lastName,
              team: driver?.team || "PIT CREW",
              teamLogoUrl: getTeamLogo(driver?.team),
              color: driver?.color || "#10b981",
              carClass: driver?.carClass,
              eventTag: "PIT EXIT",
              subtext: `STOP: ${durationSec.toFixed(1)}s • REJOINED ${posStr}${classStr}`,
            },
            expiresAt: now + EVENT_TTL_MS,
          });
        }
      }
    }
  }, [pitRecords, towerDrivers]);

  useEffect(() => {
    if (!pitExitEvent) return;
    const remaining = pitExitEvent.expiresAt - Date.now();
    if (remaining <= 0) {
      setPitExitEvent(null);
      return;
    }
    const timer = setTimeout(() => {
      setPitExitEvent(null);
    }, remaining);
    return () => clearTimeout(timer);
  }, [pitExitEvent, tick]);

  const lowerThirdEventData = useMemo<LowerThirdEventData | null>(() => {
    const now = Date.now();
    if (leaderChangeEvent && now < leaderChangeEvent.expiresAt) {
      return leaderChangeEvent.data;
    }
    if (driverSwapState && now < driverSwapState.expiresAt) {
      return driverSwapState.eventData;
    }
    if (pitExitEvent && now < pitExitEvent.expiresAt) {
      return pitExitEvent.data;
    }
    if (fastestLapState && now < fastestLapState.expiresAt) {
      return fastestLapState.eventData;
    }
    return null;
  }, [leaderChangeEvent, driverSwapState, pitExitEvent, fastestLapState]);

  // ─── P5: BATTLE ENGINE (effect + state, no memo side-effects) ───
  const [activeBattleSession, setActiveBattleSession] = useState<ActiveBattleSession | null>(() => {
    if (!params.showBattle || towerDrivers.length < 2) return null;
    const now = Date.now();
    for (let i = 0; i < Math.min(BATTLE_SCAN_DEPTH, towerDrivers.length - 1); i++) {
      const leader = towerDrivers[i];
      const chaser = towerDrivers[i + 1];
      const gap = chaser.interval;
      if (gap > 0 && gap <= BATTLE_TRIGGER_GAP && !leader.inPit && !chaser.inPit) {
        return {
          key: `${leader.number}-${chaser.number}`,
          leaderNumber: leader.number,
          chaserNumber: chaser.number,
          startTime: now,
        };
      }
    }
    return null;
  });
  const battleCooldownsRef = useRef<Map<string, number>>(new Map());

  useEffect(() => {
    if (!params.showBattle || towerDrivers.length < 2) {
      if (activeBattleSession) setActiveBattleSession(null);
      return;
    }
    const now = Date.now();

    if (activeBattleSession) {
      const session = activeBattleSession;
      let shouldEnd = false;
      if (now - session.startTime >= BATTLE_DURATION_MS) {
        shouldEnd = true;
      } else {
        const leader = towerDrivers.find((d) => d.number === session.leaderNumber);
        const chaser = towerDrivers.find((d) => d.number === session.chaserNumber);
        if (!leader || !chaser || leader.inPit || chaser.inPit || chaser.interval > BATTLE_SUSTAIN_GAP) {
          shouldEnd = true;
        }
      }
      if (shouldEnd) {
        battleCooldownsRef.current.set(session.key, now + BATTLE_COOLDOWN_MS);
        setActiveBattleSession(null);
      }
      return;
    }

    for (let i = 0; i < Math.min(BATTLE_SCAN_DEPTH, towerDrivers.length - 1); i++) {
      const leader = towerDrivers[i];
      const chaser = towerDrivers[i + 1];
      const gap = chaser.interval;
      if (gap > 0 && gap <= BATTLE_TRIGGER_GAP && !leader.inPit && !chaser.inPit) {
        const battleKey = `${leader.number}-${chaser.number}`;
        const cooldownUntil = battleCooldownsRef.current.get(battleKey) || 0;
        if (now >= cooldownUntil) {
          setActiveBattleSession({
            key: battleKey,
            leaderNumber: leader.number,
            chaserNumber: chaser.number,
            startTime: now,
          });
          break;
        }
      }
    }
  }, [towerDrivers, params.showBattle, tick, activeBattleSession]);

  const activeBattle = useMemo(() => {
    if (!params.showBattle || !activeBattleSession || towerDrivers.length < 2) return null;
    const leader = towerDrivers.find((d) => d.number === activeBattleSession.leaderNumber);
    const chaser = towerDrivers.find((d) => d.number === activeBattleSession.chaserNumber);
    if (!leader || !chaser) return null;
    return buildBattleEntry(leader, chaser, posFrame, params.unit);
  }, [activeBattleSession, towerDrivers, posFrame, params.showBattle, params.unit]);

  // ─── P1: RACE CONTROL BANNERS ───────────────────────────────────
  const flags = raceState?.flags || {};
  const seqStartTime =
    raceState?.flag_events?.sequence_start_time || raceState?.sequence_start_time || 0;

  const activeGiveBack = useMemo(() => {
    const telems = Array.isArray(raceState?.drivers_telemetry)
      ? raceState.drivers_telemetry
      : [];
    const gbTelem = telems.find(
      (t: any) => t.give_back_active && typeof t.give_back_remaining_seconds === "number" && t.give_back_remaining_seconds > 0
    );
    if (gbTelem) {
      return {
        offenderNumber: gbTelem.driver_id,
        offenderName: gbTelem.driver_name,
        targetNumber: gbTelem.give_back_target_number,
        remainingSeconds: gbTelem.give_back_remaining_seconds,
      };
    }

    const endCars = Array.isArray(raceState?.endurance_state?.cars)
      ? raceState.endurance_state.cars
      : [];
    const gbEndCar = endCars.find(
      (c: any) => c.give_back_active && typeof c.give_back_remaining_seconds === "number" && c.give_back_remaining_seconds > 0
    );
    if (gbEndCar) {
      return {
        offenderNumber: gbEndCar.car_number,
        offenderName: gbEndCar.active_driver || gbEndCar.team_name,
        targetNumber: gbEndCar.give_back_target,
        remainingSeconds: gbEndCar.give_back_remaining_seconds,
      };
    }
    return null;
  }, [raceState?.drivers_telemetry, raceState?.endurance_state?.cars]);

  const recentYellowAlert = useMemo(() => {
    if (!Array.isArray(raceState?.yellow_alerts) || raceState.yellow_alerts.length === 0) {
      return null;
    }
    const alerts = raceState.yellow_alerts;
    const nowSec = Date.now() / 1000;
    const sorted = [...alerts].sort((a: any, b: any) => (b.timestamp || 0) - (a.timestamp || 0));
    const newest = sorted[0];
    if (newest && (!newest.timestamp || nowSec - newest.timestamp <= 15)) {
      return newest;
    }
    return null;
  }, [raceState?.yellow_alerts, tick]);

  const isP1Active = Boolean(
    seqStartTime > 0 ||
      flags.red_flag ||
      flags.safety_car ||
      flags.sc_ending ||
      flags.vsc ||
      flags.yellow_flag ||
      flags.sector_1 ||
      flags.sector_2 ||
      flags.sector_3 ||
      flags.chequered ||
      flags.checkered_flag ||
      raceState?.active_penalty ||
      activeGiveBack
  );

  const fastestLapHolderName = raceState?.fastest_lap_holder;
  const fastestLapDriver =
    fastestLapHolderName && Array.isArray(raceState?.drivers)
      ? raceState.drivers.find(
          (d: any) => (d.name || "").toLowerCase() === String(fastestLapHolderName).toLowerCase()
        )
      : null;

  const p1FastestLapInfo =
    fastestLapHolderName && raceState?.overall_fastest_lap
      ? {
          number: (fastestLapDriver as any)?.number || 0,
          driverName: fastestLapHolderName,
          lapTime: formatLapTime(raceState.overall_fastest_lap),
        }
      : null;

  const stewardsBanner = useMemo<StewardsBannerData | null>(() => {
    if (activeGiveBack) {
      const tgtStr = activeGiveBack.targetNumber ? ` TO #${activeGiveBack.targetNumber}` : "";
      return {
        type: "penalty",
        title: "SAMF STEWARDS: GIVE BACK POSITION",
        subtext: `#${activeGiveBack.offenderNumber} MUST YIELD${tgtStr} • [${Math.ceil(activeGiveBack.remainingSeconds)}s]`,
        badgeType: "penalty",
        badgeColor: "#f59e0b",
        badgeSymbol: "⏱",
        countdownSeconds: activeGiveBack.remainingSeconds,
      };
    }
    if (raceState?.active_penalty) {
      const p = raceState.active_penalty;
      const pType = (p.penalty_type || "").toUpperCase();
      const infringement = (p.infringement || "").toUpperCase();
      const isJumpStart = infringement.includes("JUMP START");
      if (isJumpStart) {
        return {
          type: "penalty",
          title: "SAMF STEWARDS: FALSE START DETECTED",
          subtext: `${p.driver_name} – ${p.penalty_type || "5s"} TIME PENALTY`,
          badgeType: "penalty",
          badgeColor: "#ef4444",
          badgeSymbol: "!",
        };
      }
      const isInvestigation = pType.includes("INVESTIGATION") || pType.includes("GIVE BACK");
      return {
        type: isInvestigation ? "investigation" : "penalty",
        title: isInvestigation
          ? "SAMF STEWARDS: INCIDENT UNDER INVESTIGATION"
          : `SAMF STEWARDS: ${p.penalty_type} TIME PENALTY`,
        subtext: `${p.driver_name} – ${p.infringement}`,
        badgeType: isInvestigation ? "investigation" : "penalty",
        badgeColor: isInvestigation ? "#ffff00" : "#FF0600",
        badgeSymbol: "!",
      };
    }
    if (flags.red_flag) {
      return {
        type: "flag",
        title: "RACE CONTROL: RED FLAG",
        subtext: "SESSION SUSPENDED - RETURN TO PIT LANE",
        badgeType: "flag",
        badgeColor: "#ef4444",
      };
    }
    if (flags.safety_car || flags.sc_ending || flags.vsc) {
      return {
        type: "flag",
        title: flags.vsc ? "RACE CONTROL: VIRTUAL SAFETY CAR" : "RACE CONTROL: SAFETY CAR",
        subtext: flags.sc_ending ? "SAFETY CAR IN THIS LAP" : "SAFETY CAR DEPLOYED - NO OVERTAKING",
        badgeType: "flag",
        badgeColor: "#f59e0b",
      };
    }
    if (flags.yellow_flag || flags.sector_1 || flags.sector_2 || flags.sector_3) {
      if (recentYellowAlert) {
        const sec = recentYellowAlert.sector || (flags.sector_1 ? 1 : flags.sector_2 ? 2 : flags.sector_3 ? 3 : 1);
        const reasonText =
          recentYellowAlert.reason === "engine_off"
            ? "STOPPED ON TRACK"
            : recentYellowAlert.reason === "collision"
              ? "COLLISION"
              : recentYellowAlert.reason?.toUpperCase() || "INCIDENT";
        const driverName = recentYellowAlert.driver_name || `CAR #${recentYellowAlert.driver_id}`;
        return {
          type: "hazard",
          title: `RACE CONTROL: YELLOW FLAG (SECTOR ${sec})`,
          subtext: `INCIDENT: #${recentYellowAlert.driver_id} ${driverName} (${reasonText})`,
          badgeType: "hazard",
          badgeColor: "#eab308",
          incidentSector: sec,
        };
      }
      const sec = flags.sector_1
        ? "SECTOR 1"
        : flags.sector_2
          ? "SECTOR 2"
          : flags.sector_3
            ? "SECTOR 3"
            : "TRACK WIDE";
      return {
        type: "flag",
        title: "RACE CONTROL: YELLOW FLAG",
        subtext: `CAUTION: ${sec} - NO OVERTAKING`,
        badgeType: "flag",
        badgeColor: "#eab308",
      };
    }
    if (flags.chequered || flags.checkered_flag) {
      return {
        type: "flag",
        title: "RACE CONTROL: CHEQUERED FLAG",
        subtext: "SESSION COMPLETED",
        badgeType: "flag",
        badgeColor: "#ffffff",
      };
    }
    return null;
  }, [activeGiveBack, raceState?.active_penalty, flags, recentYellowAlert]);

  // ─── STARTING GRID COMPUTATION ──────────────────────────────────
  const gridCars = useMemo<GridCarEntry[]>(() => {
    if (!raceState) return [];
    if (raceState.session_mode === "endurance" && raceState.endurance_state?.cars) {
      const endCars = raceState.endurance_state.cars || [];
      return endCars
        .map((c: any, idx: number) => {
          const rawDrivers: string[] =
            Array.isArray(c.drivers) && c.drivers.length > 0
              ? c.drivers
              : [c.driver_1, c.driver_2, c.driver_3].filter(Boolean).length > 0
              ? [c.driver_1, c.driver_2, c.driver_3].filter(Boolean)
              : [c.active_driver || c.team_name || `Driver #${c.car_number}`];

          const rawPhotos: string[] =
            Array.isArray(c.driver_photos) && c.driver_photos.length > 0
              ? c.driver_photos
              : [c.driver_1_photo, c.driver_2_photo, c.driver_3_photo].filter((_, i) => Boolean(rawDrivers[i]));

          return {
            number: c.car_number,
            position: c.grid_position || idx + 1,
            team: c.team_name || "TEAM",
            teamLogoUrl: c.logo_url || getTeamLogo(c.team_name),
            color: c.color || "#e10600",
            carClass: c.car_class,
            drivers: rawDrivers.map((dName, dIdx) => ({
              name: dName,
              photoUrl: rawPhotos[dIdx] || "",
            })),
          };
        })
        .sort((a: GridCarEntry, b: GridCarEntry) => a.position - b.position);
    }

    const sprDrivers = raceState.drivers || [];
    return sprDrivers
      .map((d: any, idx: number) => ({
        number: d.number,
        position: d.grid_position || idx + 1,
        team: d.team || "TEAM",
        teamLogoUrl: getTeamLogo(d.team),
        color: d.color || "#e10600",
        drivers: [
          {
            name: d.name,
            photoUrl: d.photo_url || "",
          },
        ],
      }))
      .sort((a: GridCarEntry, b: GridCarEntry) => a.position - b.position);
  }, [raceState]);

  const isGridActive = Boolean(
    (params.showGrid ||
      raceState?.race_state === "preparing" ||
      raceState?.race_state === "grid" ||
      raceState?.show_grid) &&
      seqStartTime === 0 &&
      !flags.red_flag &&
      !flags.safety_car &&
      gridCars.length > 0
  );

  const isBottomGraphicActive = Boolean(lowerThirdEventData || activeBattle);

  let activePriorityLevel: "P1" | "P2" | "P3" | "P4" | "P5" | "P6" = "P6";
  if (isP1Active) activePriorityLevel = "P1";
  else if (activeInPitCars.length > 0) activePriorityLevel = "P2";
  else if (driverSwapState) activePriorityLevel = "P3";
  else if (fastestLapState) activePriorityLevel = "P4";
  else if (lowerThirdEventData) activePriorityLevel = "P3";
  else if (activeBattle) activePriorityLevel = "P5";

  return {
    isP1Active,
    p1Data: {
      flags,
      seqStartTime,
      activePenalty: raceState?.active_penalty || null,
      fastestLap: p1FastestLapInfo,
      stewardsBanner,
    },
    isP2Active: activeInPitCars.length > 0,
    pitStopData: activePitStop,
    activeInPitCars,
    isP3Active: Boolean(driverSwapState),
    driverSwapData: driverSwapState ? driverSwapState.swapData : null,
    isP4Active: Boolean(fastestLapState),
    fastestLapPopupData: fastestLapState ? fastestLapState.popupData : null,
    lowerThirdEventData,
    isBottomGraphicActive,
    isP5Active: Boolean(activeBattle),
    battleData: activeBattle,
    cockpitFocusDriver,
    isManualOverride,
    directorStatus,
    activePriorityLevel,
    isGridActive,
    gridCars,
  };
}
