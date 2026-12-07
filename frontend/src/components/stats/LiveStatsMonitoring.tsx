import React, { useEffect, useState, useMemo, useRef } from "react";
import { Gauge, Clock, Layers, Award } from "lucide-react";
import { BaseWebSocket } from "../../services/baseWebSocket";
import { formatLapTime, formatTime } from "../../utils/formatters";
import { resolveActiveFlag } from "../../utils/flagUtils";
import {
  computeStandingGaps,
  mpsToKmh,
  mpsToMph,
  normalizeGear,
  normalizeRpm,
  sanitizeImageUrl,
  sortNonEnduranceDrivers,
} from "../../utils/telemetry";
import { getTeamLogo } from "../../config/cdn";
import { AppTopBar } from "../layout/AppTopBar";
import { StandingsTable, type LiveCarTelemetry } from "./StandingsTable";
import { CockpitTelemetryCard } from "./CockpitTelemetryCard";
import { TelemetryGridView } from "./TelemetryGridView";

function formatGearDisplay(gear: number | null, fallback: number | string = "N"): number | string {
  if (gear === null) return fallback;
  if (gear === 0) return "N";
  if (gear === -1) return "R";
  return gear;
}

const MODE_LABELS: Record<string, string> = {
  sprint: "Sprint",
  qualifying: "Qualifying",
  endurance: "WEC",
};

const FLAG_META: Record<string, { label: string; tone: "green" | "amber" | "red" | "neutral" }> = {
  red: { label: "Red Flag", tone: "red" },
  checkered: { label: "Finished", tone: "neutral" },
  sc: { label: "Safety Car", tone: "amber" },
  sc_ending: { label: "SC In", tone: "amber" },
  yellow: { label: "Yellow Flag", tone: "amber" },
  green: { label: "Green Flag", tone: "green" },
  formation: { label: "Formation", tone: "neutral" },
};

export const LiveStatsMonitoring: React.FC = () => {
  const [speedUnit, setSpeedUnit] = useState<"km/h" | "mph">("km/h");
  const [activeTab, setActiveTab] = useState<"cockpit" | "grid">("cockpit");
  const [selectedCarNum, setSelectedCarNum] = useState<number | null>(null);

  const [wsConnected, setWsConnected] = useState(false);
  const [sessionMode, setSessionMode] = useState<string>("sprint");
  const [flags, setFlags] = useState<any>({});
  const [sessionTime, setSessionTime] = useState<number>(0);
  const [leaderLap, setLeaderLap] = useState<number>(0);
  const [totalLaps, setTotalLaps] = useState<number>(0);
  const [carsTelemetry, setCarsTelemetry] = useState<Map<number, LiveCarTelemetry>>(new Map());
  const [fastestLapHolder, setFastestLapHolder] = useState<{
    name: string;
    lapTime: string;
    carNumber?: number;
  } | null>(null);

  const prevPositionsRef = useRef<Map<number, number>>(new Map());

  useEffect(() => {
    const client = new BaseWebSocket({
      role: "live",
      onOpen: () => setWsConnected(true),
      onClose: () => setWsConnected(false),
      onError: () => setWsConnected(false),
      onMessage: (data) => {
        if (!data) return;

        if (data.type === "pos" && Array.isArray(data.cars)) {
          setCarsTelemetry((prev) => {
            const next = new Map(prev);
            for (const row of data.cars as any[]) {
              const num = row[0];
              const speedMps = typeof row[4] === "number" ? row[4] : 0;
              const rpmNorm = normalizeRpm(row[5]);
              const gearNorm = normalizeGear(row[6]);
              const inPitVal = Boolean(row[7]);
              const sectorVal = row[8] || 1;
              const dRace = row[3] || 0;

              const existing = next.get(num);
              if (existing) {
                next.set(num, {
                  ...existing,
                  speed: mpsToKmh(speedMps),
                  speedMph: mpsToMph(speedMps),
                  rpm: row[5] != null && row[5] >= 0 ? rpmNorm : existing.rpm,
                  gear: formatGearDisplay(gearNorm, existing.gear),
                  inPit: inPitVal,
                  sector: sectorVal,
                  dRaceM: dRace,
                });
              } else {
                next.set(num, {
                  number: num,
                  name: `CAR #${num}`,
                  team: "",
                  color: "#F59E0B",
                  position: next.size + 1,
                  speed: mpsToKmh(speedMps),
                  speedMph: mpsToMph(speedMps),
                  rpm: rpmNorm,
                  gear: formatGearDisplay(gearNorm, "N"),
                  throttle: 0,
                  brake: 0,
                  inPit: inPitVal,
                  sector: sectorVal,
                  dRaceM: dRace,
                  timeDiff: 0,
                  interval: 0,
                  lapsBehindLeader: 0,
                  bestLap: null,
                  lastLap: null,
                  hasBlueFlag: false,
                  isFinished: false,
                  penaltySeconds: 0,
                });
              }
            }
            return next;
          });
        }

        if (data.type === "state" || data.flags || data.race_state) {
          const mode = data.session_mode || "sprint";
          if (data.session_mode) setSessionMode(data.session_mode);
          if (data.flags) setFlags(data.flags);
          if (data.leader_lap !== undefined) setLeaderLap(data.leader_lap);
          if (data.total_laps !== undefined) setTotalLaps(data.total_laps);

          const sTime =
            data.session_time !== undefined
              ? data.session_time
              : data.race_elapsed_secs !== undefined
                ? data.race_elapsed_secs
                : typeof data.race_state === "object"
                  ? data.race_state?.session_time
                  : undefined;
          if (sTime !== undefined) setSessionTime(sTime);

          if (data.fastest_lap_holder && (data.overall_fastest_lap || data.fastest_lap_time)) {
            const fTime = data.overall_fastest_lap ?? data.fastest_lap_time;
            setFastestLapHolder({
              name: data.fastest_lap_holder,
              lapTime: fTime ? formatLapTime(fTime) : "--:--.---",
              carNumber: data.fastest_lap_holder_id,
            });
          } else if (data.fastest_lap_holder === null || data.overall_fastest_lap === null) {
            setFastestLapHolder(null);
          }

          setCarsTelemetry((prev) => {
            const next = new Map<number, LiveCarTelemetry>();

            if (mode === "endurance" && Array.isArray(data.endurance_state?.cars)) {
              for (const c of data.endurance_state.cars as any[]) {
                const existing = prev.get(c.car_number);
                const pos = c.overall_position || 1;
                const prevPos = prevPositionsRef.current.get(c.car_number) ?? pos;
                prevPositionsRef.current.set(c.car_number, pos);

                const speedMps = c.current_speed_mps ?? 0;
                const speedKmh = existing?.speed || mpsToKmh(speedMps);
                const speedMph = existing?.speedMph || mpsToMph(speedMps);

                next.set(c.car_number, {
                  number: c.car_number,
                  name: c.active_driver || c.driver_1 || `CAR #${c.car_number}`,
                  team: c.team_name || "",
                  color: c.color || "#F59E0B",
                  logoUrl: sanitizeImageUrl(getTeamLogo(c.team_name, c.logo_url)),
                  carClass: c.car_class || "HYPERCAR",
                  position: pos,
                  speed: speedKmh,
                  speedMph,
                  rpm: existing?.rpm ?? 0,
                  gear: existing?.gear ?? "N",
                  throttle: existing?.throttle ?? 0,
                  brake: existing?.brake ?? 0,
                  inPit: Boolean(c.in_pit),
                  sector: c.current_sector || existing?.sector || 1,
                  dRaceM: c.d_race_m ?? existing?.dRaceM ?? 0,
                  timeDiff: c.gap_to_overall_leader ?? c.gap_to_leader ?? 0,
                  interval: c.interval_overall ?? c.interval ?? 0,
                  lapsBehindLeader: 0,
                  bestLap: c.best_lap ?? null,
                  lastLap: c.last_lap_time ?? null,
                  hasBlueFlag: Boolean(c.has_blue_flag),
                  isFinished: Boolean(c.is_finished),
                  penaltySeconds: c.penalty_seconds || 0,
                  posChange: prevPos - pos,
                });
              }
              return next;
            }

            const driversList: any[] = Array.isArray(data.drivers) ? data.drivers : [];
            const telemMap = new Map<number, any>();
            (data.drivers_telemetry || []).forEach((t: any) => telemMap.set(t.driver_id, t));

            const candidates = driversList.map((d) => {
              const telem = telemMap.get(d.number);
              const existing = prev.get(d.number);
              return {
                driver: d,
                telem,
                existing,
                driverNumber: d.number,
                gridPosition: d.grid_position || 0,
                currentLap: telem?.current_lap ?? 0,
                dRaceM: telem?.d_race_m ?? existing?.dRaceM ?? 0,
                speedMps: telem?.speed_mps ?? 0,
                isFinished: Boolean(telem?.is_finished),
                finishOrderIdx: telem?.finish_order_idx ?? null,
                bestLap: telem?.best_lap ?? d.best_lap ?? null,
                lastLapRecordedAt: telem?.last_lap_recorded_at ?? 0,
                gapToLeader: typeof telem?.gap_to_leader === "number" ? telem.gap_to_leader : 0,
                interval: typeof telem?.interval === "number" ? telem.interval : 0,
                lapsBehindLeader: telem?.laps_behind_leader ?? 0,
                lapsBehindPrev: telem?.laps_behind_prev ?? 0,
                timeDiffMs: telem?.time_diff ?? 0,
              };
            });

            const sorted = sortNonEnduranceDrivers(candidates, mode);
            const gaps = computeStandingGaps(sorted, mode);

            sorted.forEach((item, idx) => {
              const { driver: d, telem, existing } = item;
              const currentPos = idx + 1;
              const prevPos = prevPositionsRef.current.get(d.number) ?? currentPos;
              prevPositionsRef.current.set(d.number, currentPos);

              const hasTelemSpeed = typeof telem?.speed_mps === "number";
              const speedKmh = hasTelemSpeed ? mpsToKmh(telem.speed_mps) : (existing?.speed ?? 0);
              const speedMph = hasTelemSpeed ? mpsToMph(telem.speed_mps) : (existing?.speedMph ?? 0);
              const gearNorm = normalizeGear(telem?.gear);
              const rpmVal =
                telem?.rpm != null && telem.rpm >= 0 ? normalizeRpm(telem.rpm) : (existing?.rpm ?? 0);
              const computed = gaps[idx];

              next.set(d.number, {
                number: d.number,
                name: d.name || `Driver ${d.number}`,
                team: d.team || "",
                color: d.color || "#F59E0B",
                logoUrl: sanitizeImageUrl(telem?.logo_url || getTeamLogo(d.team)),
                photoUrl: sanitizeImageUrl(d.photo_url || ""),
                position: currentPos,
                speed: speedKmh,
                speedMph,
                rpm: rpmVal,
                gear: formatGearDisplay(gearNorm, existing?.gear ?? "N"),
                throttle: telem?.throttle != null ? Math.round(telem.throttle * 100) : (existing?.throttle ?? 0),
                brake: telem?.brake != null ? Math.round(telem.brake * 100) : (existing?.brake ?? 0),
                inPit: Boolean(telem?.in_pit || d.is_in_pit),
                sector: telem?.current_sector || existing?.sector || 1,
                dRaceM: item.dRaceM,
                timeDiff: computed.gapToLeader,
                interval: computed.interval,
                lapsBehindLeader: computed.lapsBehindLeader,
                bestLap: item.bestLap,
                lastLap: telem?.last_lap_time ?? null,
                hasBlueFlag: Boolean(telem?.has_blue_flag || d.blue_flag),
                isFinished: item.isFinished,
                penaltySeconds: telem?.penalty_seconds ?? d.total_penalty_seconds ?? 0,
                posChange: prevPos - currentPos,
              });
            });

            return next;
          });
        }
      },
    });

    client.connect();
    return () => client.disconnect();
  }, []);

  const sortedCars = useMemo(() => {
    const list = Array.from(carsTelemetry.values());
    list.sort((a, b) => a.position - b.position || b.dRaceM - a.dRaceM);
    return list;
  }, [carsTelemetry]);

  const focusedCar = useMemo(() => {
    if (selectedCarNum !== null) {
      return carsTelemetry.get(selectedCarNum) || sortedCars[0] || null;
    }
    return sortedCars[0] || null;
  }, [selectedCarNum, carsTelemetry, sortedCars]);

  const activeFlagInfo = useMemo(() => {
    const resolved = resolveActiveFlag(flags);
    if (!resolved.active) return { label: "Standby", tone: "neutral" as const };
    return FLAG_META[resolved.type] || { label: resolved.label, tone: "neutral" as const };
  }, [flags]);

  return (
    <div className="min-h-screen bg-[#090B0E] text-[#F1F5F9] font-sans flex flex-col select-none antialiased">
      <AppTopBar
        activeView="stats"
        testId="stats-header"
        connectionStatus={wsConnected ? "connected" : "reconnecting"}
        raceStateLabel={activeFlagInfo.label}
        raceStateTone={activeFlagInfo.tone}
        leaderLap={leaderLap}
        totalLaps={totalLaps}
        extraMeta={
          <>
            <span className="text-slate-700" aria-hidden="true">/</span>
            <span className="inline-flex items-center gap-1.5 text-slate-300 font-mono">
              <Clock className="w-3.5 h-3.5 text-slate-500" strokeWidth={1.75} />
              <span>{formatTime(sessionTime, true)}</span>
            </span>
            <span className="text-slate-700" aria-hidden="true">/</span>
            <span className="text-slate-400">{MODE_LABELS[sessionMode] || sessionMode}</span>
          </>
        }
        rightSlot={
          <div className="flex items-center gap-1.5">
            {/* Speed Unit Segmented Control */}
            <div className="flex rounded-md bg-[#171C26] p-0.5 border border-[#2A3242] text-[11px] font-mono">
              <button
                type="button"
                aria-pressed={speedUnit === "km/h"}
                onClick={() => setSpeedUnit("km/h")}
                className={`px-2 py-0.5 rounded transition-colors cursor-pointer whitespace-nowrap ${
                  speedUnit === "km/h"
                    ? "bg-amber-500 text-[#090B0E] font-bold"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                KM/H
              </button>
              <button
                type="button"
                aria-pressed={speedUnit === "mph"}
                onClick={() => setSpeedUnit("mph")}
                className={`px-2 py-0.5 rounded transition-colors cursor-pointer whitespace-nowrap ${
                  speedUnit === "mph"
                    ? "bg-amber-500 text-[#090B0E] font-bold"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                MPH
              </button>
            </div>

            {/* View Switch Segmented Control */}
            <div className="flex rounded-md bg-[#171C26] p-0.5 border border-[#2A3242] text-xs">
              <button
                type="button"
                aria-pressed={activeTab === "cockpit"}
                onClick={() => setActiveTab("cockpit")}
                title="Standings & Cockpit"
                className={`px-2 py-0.5 rounded inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === "cockpit"
                    ? "bg-[#2A3242] text-white font-semibold"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                <Gauge className="w-3.5 h-3.5 text-amber-400" strokeWidth={1.75} />
                <span className="hidden sm:inline">Standings</span>
              </button>
              <button
                type="button"
                aria-pressed={activeTab === "grid"}
                onClick={() => setActiveTab("grid")}
                title="Telemetry Grid"
                className={`px-2 py-0.5 rounded inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === "grid"
                    ? "bg-[#2A3242] text-white font-semibold"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                <Layers className="w-3.5 h-3.5 text-amber-400" strokeWidth={1.75} />
                <span className="hidden sm:inline">Grid</span>
              </button>
            </div>
          </div>
        }
      />

      <main className="flex-1 p-3.5 sm:p-5 max-w-[1600px] mx-auto w-full flex flex-col gap-3.5">
        {/* Session Fastest Lap Banner (FIA Purple Semantic Accent) */}
        {fastestLapHolder && (
          <div className="px-3.5 py-2 rounded-md bg-purple-950/40 border border-purple-500/40 flex items-center justify-between gap-3 text-xs tabular-nums">
            <div className="flex items-center gap-2 min-w-0">
              <Award className="w-4 h-4 text-purple-400 shrink-0" strokeWidth={1.75} />
              <span className="text-purple-300 font-medium whitespace-nowrap">Fastest Lap:</span>
              <span className="font-f1-bold text-white uppercase truncate">
                {fastestLapHolder.name}
              </span>
              {fastestLapHolder.carNumber && (
                <span className="font-mono text-purple-300 shrink-0">
                  #{fastestLapHolder.carNumber}
                </span>
              )}
            </div>
            <span className="font-mono font-bold text-purple-300 text-sm shrink-0">
              {fastestLapHolder.lapTime}
            </span>
          </div>
        )}

        {activeTab === "cockpit" ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-start">
            <div className="lg:col-span-7">
              <StandingsTable
                cars={sortedCars}
                focusedCarNumber={focusedCar?.number ?? null}
                speedUnit={speedUnit}
                wsConnected={wsConnected}
                onSelectCar={setSelectedCarNum}
              />
            </div>

            <div className="lg:col-span-5 lg:sticky lg:top-16">
              <CockpitTelemetryCard car={focusedCar} speedUnit={speedUnit} />
            </div>
          </div>
        ) : (
          <TelemetryGridView
            cars={sortedCars}
            speedUnit={speedUnit}
            onFocusCar={(num) => {
              setSelectedCarNum(num);
              setActiveTab("cockpit");
            }}
          />
        )}
      </main>
    </div>
  );
};
