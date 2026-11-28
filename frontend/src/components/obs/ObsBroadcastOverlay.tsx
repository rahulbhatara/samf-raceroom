import React, { useEffect, useState, useMemo, useRef } from "react";
import type { TowerDriverEntry } from "./obsTypes";
import { FiaCockpitTelemetry } from "./FiaCockpitTelemetry";
import { ObsRaceControlBanner } from "./ObsRaceControlBanner";
import { ObsInPitStack } from "./ObsInPitStack";
import { ObsEventLowerThird } from "./ObsEventLowerThird";
import { ObsBattleBar } from "./ObsBattleBar";
import { ObsStartingGrid } from "./ObsStartingGrid";
import { RawTelemetryInput } from "./useTelemetryLerp";
import { useAutonomousDirector, CarPosRow } from "./useAutonomousDirector";
import { BaseWebSocket } from "../../services/baseWebSocket";
import { getTeamLogo } from "../../config/cdn";

// rpm uplink may arrive as 0-1 normalized, raw RPM (>1.5), -1 unknown, or null.
function normalizeRpm(raw: unknown): number {
  if (typeof raw !== "number" || Number.isNaN(raw)) return 0;
  if (raw < 0) return 0;
  if (raw > 1.5) return Math.max(0, Math.min(1, raw / 13000));
  return Math.max(0, Math.min(1, raw));
}

function normalizeGear(raw: unknown): number {
  if (typeof raw !== "number" || Number.isNaN(raw)) return 0;
  if (raw === -99) return 0;
  return raw;
}

interface TowerRow extends TowerDriverEntry {
  _dRace: number;
}

const SEQ_GRACE_MS = 2000;

export const ObsBroadcastOverlay: React.FC = () => {
  // URL params. Tower removed: ?tower=1 is now a no-op kept for old bookmarks.
  const [params] = useState(() => {
    if (typeof window === "undefined") {
      return {
        unit: "km/h" as "km/h" | "mph",
        focus: null as number | null,
        showTelemetry: true,
        showBanners: true,
        showBattle: true,
        showTower: false,
        showGrid: false,
        sound: false,
        cleanFeed: false,
      };
    }
    const q = new URLSearchParams(window.location.search);
    const focusRaw = q.get("focus");
    const focusParsed = focusRaw ? parseInt(focusRaw, 10) : NaN;
    return {
      unit: (q.get("unit") === "mph" ? "mph" : "km/h") as "km/h" | "mph",
      focus: Number.isFinite(focusParsed) && focusParsed > 0 ? focusParsed : null,
      showTelemetry: q.get("telemetry") !== "0" && q.get("hud") !== "0",
      showBanners: q.get("banner") !== "0" && q.get("banners") !== "0",
      showBattle: q.get("battle") !== "0",
      showTower: false,
      showGrid: q.get("grid") === "1" || q.get("starting_grid") === "1",
      sound: q.get("sound") === "1",
      cleanFeed: q.get("clean") === "1" || q.get("graphics") === "0",
    };
  });

  const [raceState, setRaceState] = useState<any>(null);
  const [posFrame, setPosFrame] = useState<CarPosRow[]>([]);
  const [posAt, setPosAt] = useState(0);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const applyData = (data: any) => {
      if (!data || typeof data !== "object") return;
      if (data.type === "pos" && Array.isArray(data.cars)) {
        // Row: [num, x, y, d, speed, rpm, gear, in_pit, sector]
        const parsed: CarPosRow[] = data.cars.map((row: any[]) => ({
          number: row[0],
          x: row[1],
          y: row[2],
          d_race_m: row[3],
          speed: row[4],
          rpm: row[5],
          gear: row[6],
          in_pit: row[7],
          sector: row[8],
        }));
        setPosFrame(parsed);
        setPosAt(Date.now());
      } else if (data.type === "state") {
        setRaceState(data);
      }
    };

    const onMessage = (data: any) => {
      // Ignore incoming live WebSocket packets if mock testing mode is active
      if (typeof window !== "undefined" && (window as any).__obsMockActive) return;
      applyData(data);
    };

    if (typeof window !== "undefined") {
      (window as any).__sendObsMock = (data: any) => {
        (window as any).__obsMockActive = true;
        applyData(data);
      };
      (window as any).__setObsMockActive = (active: boolean) => {
        (window as any).__obsMockActive = active;
      };
    }

    const wsClient = new BaseWebSocket({
      role: "live",
      onMessage,
    });
    wsClient.connect();
    return () => {
      if (typeof window !== "undefined") {
        delete (window as any).__sendObsMock;
        delete (window as any).__setObsMockActive;
        delete (window as any).__obsMockActive;
      }
      wsClient.disconnect();
    };
  }, []);

  const towerDrivers = useMemo<TowerDriverEntry[]>(() => {
    if (!raceState) return [];

    const driversMap = new Map<number, any>();
    (raceState.drivers || []).forEach((d: any) => driversMap.set(d.number, d));

    const telemMap = new Map<number, any>();
    (raceState.drivers_telemetry || []).forEach((t: any) => telemMap.set(t.driver_id, t));

    const posMap = new Map<number, CarPosRow>();
    posFrame.forEach((p) => posMap.set(p.number, p));

    if (raceState.session_mode === "endurance" && raceState.endurance_state?.cars) {
      const endCars = raceState.endurance_state?.cars || [];
      const list: TowerRow[] = endCars.map((c: any) => {
        const posRow = posMap.get(c.car_number);
        const activeName = c.active_driver || c.team_name || `CAR ${c.car_number}`;
        const gap = c.gap_to_overall_leader ?? c.gap_to_leader ?? 0;
        const interval = c.interval_overall ?? c.interval ?? 0;
        const isFastest = Boolean(
          raceState.fastest_lap_holder &&
            (raceState.fastest_lap_holder === activeName ||
              String(raceState.fastest_lap_holder).includes(activeName))
        );
        const activeIdx = Array.isArray(c.drivers) ? c.drivers.indexOf(activeName) : -1;
        const activePhoto =
          activeIdx >= 0 && Array.isArray(c.driver_photos) && c.driver_photos[activeIdx]
            ? c.driver_photos[activeIdx]
            : (Array.isArray(c.driver_photos) ? c.driver_photos[0] : "") || "";
        return {
          number: c.car_number,
          name: activeName,
          shortName: String(activeName).slice(0, 3).toUpperCase(),
          team: c.team_name,
          teamLogoUrl: c.logo_url || getTeamLogo(c.team_name),
          color: c.color || "#E10600",
          photoUrl: activePhoto,
          position: c.overall_position || 1,
          gap,
          interval,
          lastLap: c.last_lap_time ?? 0,
          bestLap: c.best_lap ?? null,
          isFastestLap: isFastest,
          inPit: Boolean(posRow ? posRow.in_pit : c.in_pit),
          posChange: 0,
          carClass: c.car_class,
          _dRace: c.d_race_m || 0,
        };
      });
      list.sort((a, b) => a.position - b.position);
      return list;
    }

    const list: TowerRow[] = Array.from(driversMap.values()).map((d) => {
      const telem = telemMap.get(d.number);
      const posRow = posMap.get(d.number);
      const dRace = posRow?.d_race_m ?? telem?.d_race_m ?? 0;
      // Prefer authoritative server gap; fall back to legacy CEF time_diff (ms).
      const gap =
        typeof telem?.gap_to_leader === "number"
          ? telem.gap_to_leader
          : (telem?.time_diff ?? 0) / 1000.0;
      const inPit = Boolean(posRow ? posRow.in_pit : telem?.in_pit);
      const isFastest = Boolean(
        raceState?.fastest_lap_holder &&
          (raceState.fastest_lap_holder === d.name || raceState.fastest_lap_holder_id === d.number)
      );
      return {
        number: d.number,
        name: d.name,
        shortName: String(d.name).slice(0, 3).toUpperCase(),
        team: d.team,
        teamLogoUrl: getTeamLogo(d.team),
        color: d.color || "#E10600",
        photoUrl: d.photo_url || "",
        position: d.grid_position || 1,
        gap,
        interval: gap,
        lastLap: telem?.last_lap_time ?? 0,
        bestLap: telem?.best_lap ?? null,
        isFastestLap: isFastest,
        inPit,
        posChange: 0,
        _dRace: dRace,
      };
    });

    // Sort by distance, then recompute interval as gap-to-car-ahead.
    // Clamp negative deltas to 0 so out-of-order snapshots don't show junk.
    list.sort((a, b) => b._dRace - a._dRace);
    let prevGap = 0;
    list.forEach((entry, idx) => {
      entry.position = idx + 1;
      if (idx === 0) {
        entry.interval = 0;
        prevGap = entry.gap;
      } else {
        entry.interval = Math.max(0, entry.gap - prevGap);
        prevGap = entry.gap;
      }
    });

    return list;
  }, [raceState, posFrame]);

  const director = useAutonomousDirector(towerDrivers, raceState, posFrame, params);

  // Keep start gantry mounted briefly after seqStartTime resets so
  // "LIGHTS OUT" is visible instead of unmounting instantly.
  const seqStartTime = director.p1Data?.seqStartTime ?? 0;
  const seqEndAtRef = useRef(0);
  const prevSeqRef = useRef(0);
  if (prevSeqRef.current > 0 && seqStartTime === 0 && seqEndAtRef.current === 0) {
    seqEndAtRef.current = Date.now();
  }
  if (seqStartTime > 0) {
    seqEndAtRef.current = 0;
  }
  prevSeqRef.current = seqStartTime;
  const seqVisible =
    seqStartTime > 0 || (seqEndAtRef.current > 0 && Date.now() - seqEndAtRef.current < SEQ_GRACE_MS);

  const focusTelemetry = useMemo<RawTelemetryInput>(() => {
    if (!director.cockpitFocusDriver) {
      return { speedMps: 0, rpm: 0, gear: 0, speedUnit: "mph" };
    }
    const targetNumber = director.cockpitFocusDriver.number;
    const posRow = posFrame.find((p) => p.number === targetNumber);
    const telem = (raceState?.drivers_telemetry || []).find(
      (t: any) => t.driver_id === targetNumber
    );
    const rawRpm = posRow && posRow.rpm >= 0 ? posRow.rpm : (telem?.rpm ?? 0);
    const rawGear = posRow && posRow.gear !== -99 ? posRow.gear : (telem?.gear ?? 0);
    return {
      speedMps: posRow?.speed ?? telem?.speed_mps ?? 0,
      rpm: normalizeRpm(rawRpm),
      gear: normalizeGear(rawGear),
      speedUnit: "mph",
    };
  }, [director.cockpitFocusDriver, posFrame, raceState]);

  // Gate HUD until live data is fresh so we never show "0 km/h / N".
  const hasFreshPos = posAt > 0 && Date.now() - posAt < 2500;
  const hasFocusTelem = (raceState?.drivers_telemetry || []).some(
    (t: any) => t.driver_id === director.cockpitFocusDriver?.number
  );
  const showHud =
    params.showTelemetry &&
    director.cockpitFocusDriver &&
    !director.isGridActive &&
    (hasFreshPos || hasFocusTelem);

  const isGraphicsActive = raceState?.graphics_active !== false && !params.cleanFeed;
  if (!isGraphicsActive) {
    return (
      <div
        data-testid="obs-overlay-root"
        data-status="clean-feed"
        className="relative w-screen h-screen overflow-hidden pointer-events-none select-none cursor-default"
        style={{ background: "transparent", backgroundColor: "transparent" }}
      />
    );
  }

  return (
    <div
      data-testid="obs-overlay-root"
      data-director-status={director.directorStatus}
      data-priority-level={director.activePriorityLevel}
      className="relative w-screen h-screen overflow-hidden pointer-events-none select-none cursor-default"
      style={{
        background: "transparent",
        backgroundColor: "transparent",
      }}
    >
      {params.showBanners && director.p1Data && (director.p1Data.stewardsBanner || seqVisible) && (
        <div className="absolute top-6 left-1/2 -translate-x-1/2 z-50 pointer-events-none">
          <ObsRaceControlBanner
            bannerData={director.p1Data.stewardsBanner}
            seqStartTime={seqStartTime}
            sound={params.sound}
          />
        </div>
      )}

      {director.isGridActive && director.gridCars.length > 0 && (
        <div className="fixed inset-0 z-40 pointer-events-none flex flex-col items-center justify-center bg-black/60 backdrop-blur-xs transition-opacity duration-500 animate-fade-in">
          <ObsStartingGrid
            cars={director.gridCars}
            sessionTitle={raceState?.grid_title || "STARTING GRID"}
            sessionTitleImage={raceState?.grid_title_image || ""}
            sponsors={raceState?.sponsors}
          />
        </div>
      )}

      {director.activeInPitCars.length > 0 && (
        <div
          className="absolute left-6 z-30 pointer-events-none"
          style={{ bottom: "260px" }}
        >
          <ObsInPitStack cars={director.activeInPitCars} />
        </div>
      )}

      <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-40 pointer-events-none h-[82px] flex items-end justify-center overflow-hidden">
        {director.lowerThirdEventData ? (
          <ObsEventLowerThird data={director.lowerThirdEventData} />
        ) : params.showBattle && director.isP5Active && director.battleData ? (
          <ObsBattleBar
            leader={director.battleData.leader}
            chaser={director.battleData.chaser}
            gapSeconds={director.battleData.gapSeconds}
            battleTitle={director.battleData.battleTitle}
          />
        ) : null}
      </div>

      {showHud && director.cockpitFocusDriver && (
        <div
          className={`absolute bottom-6 right-6 z-30 pointer-events-none transition-opacity duration-300 ${
            director.isBottomGraphicActive ? "opacity-0" : "opacity-100"
          }`}
        >
          <FiaCockpitTelemetry
            driver={director.cockpitFocusDriver}
            rawTelemetry={focusTelemetry}
          />
        </div>
      )}
    </div>
  );
};
