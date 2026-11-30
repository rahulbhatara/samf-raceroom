import React, { useEffect, useState, useMemo, useRef } from "react";
import {
  Gauge,
  Activity,
  Trophy,
  Clock,
  Layers,
  Sparkles,
} from "lucide-react";
import { BaseWebSocket } from "../../services/baseWebSocket";
import { formatLapTime, formatHudLapTime, formatF1Name, formatTime } from "../../utils/formatters";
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

interface LiveCarTelemetry {
  number: number;
  name: string;
  team: string;
  color: string;
  logoUrl?: string;
  photoUrl?: string;
  carClass?: string;
  position: number;
  speed: number;
  speedMph: number;
  rpm: number;
  gear: number | string;
  throttle: number;
  brake: number;
  inPit: boolean;
  sector: number;
  dRaceM: number;
  timeDiff: number;
  interval: number;
  lapsBehindLeader: number;
  bestLap: number | null;
  lastLap: number | null;
  hasBlueFlag: boolean;
  isFinished: boolean;
  penaltySeconds: number;
  posChange?: number;
}

function formatGearDisplay(gear: number | null, fallback: number | string = "N"): number | string {
  if (gear === null) return fallback;
  if (gear === 0) return "N";
  if (gear === -1) return "R";
  return gear;
}

const FLAG_BADGE_CLASSES: Record<string, string> = {
  red: "bg-red-600 text-white animate-pulse",
  checkered: "bg-zinc-100 text-black font-black",
  sc: "bg-amber-400 text-black animate-pulse",
  sc_ending: "bg-orange-500 text-white",
  yellow: "bg-yellow-400 text-black",
  green: "bg-emerald-500 text-white",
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

        // High-frequency pos frames: [num, x, y, d_race_m, speed_mps, rpm (0..1 or -1), gear (int or -99), in_pit, sector]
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
                  color: "#E10600",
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
                  color: c.color || "#E10600",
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
                color: d.color || "#E10600",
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
    if (!resolved.active) {
      return { label: "RACE READY", bg: "bg-zinc-800 text-zinc-300" };
    }
    return {
      label: resolved.type === "sc_ending" ? "SC IN THIS LAP" : resolved.label,
      bg: FLAG_BADGE_CLASSES[resolved.type] || "bg-zinc-800 text-zinc-300",
    };
  }, [flags]);

  return (
    <div className="min-h-screen bg-[#07080b] text-zinc-100 font-sans flex flex-col select-none antialiased">
      <header className="h-16 px-4 md:px-8 border-b border-zinc-800/80 bg-zinc-950/80 backdrop-blur-md flex items-center justify-between z-30 sticky top-0">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-red-600 shadow-[0_0_15px_rgba(225,6,0,0.5)]">
            <Trophy className="w-5 h-5 text-white" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-orbitron font-black text-sm md:text-base tracking-wider text-white">
                SAMC RACEROOM
              </h1>
              <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase tracking-wider bg-zinc-800 text-zinc-300 border border-zinc-700">
                LIVE TELEMETRY & STATS
              </span>
            </div>
            <div className="flex items-center gap-2 mt-0.5 text-xs text-zinc-400 font-mono">
              <span className="flex items-center gap-1.5">
                <span className={`w-2 h-2 rounded-full ${wsConnected ? "bg-emerald-500 animate-ping" : "bg-red-500"}`} />
                <span className={wsConnected ? "text-emerald-400 font-semibold" : "text-red-400 font-semibold"}>
                  {wsConnected ? "LIVE WS CONNECTED" : "CONNECTING..."}
                </span>
              </span>
              <span>•</span>
              <span className="uppercase text-zinc-300 font-bold tracking-wider">
                {sessionMode} MODE
              </span>
            </div>
          </div>
        </div>

        <div className="hidden lg:flex items-center gap-4">
          <div className={`px-3 py-1 rounded-md text-xs font-f1-bold font-black tracking-widest uppercase shadow-sm ${activeFlagInfo.bg}`}>
            {activeFlagInfo.label}
          </div>

          <div className="flex items-center gap-4 px-3 py-1 rounded-lg bg-zinc-900 border border-zinc-800 font-mono text-xs">
            <div className="flex items-center gap-1.5 text-zinc-300">
              <Clock className="w-3.5 h-3.5 text-amber-400" />
              <span className="text-white font-bold">{formatTime(sessionTime, true)}</span>
            </div>
            <span className="text-zinc-700">|</span>
            <div className="flex items-center gap-1.5 text-zinc-300">
              <span className="text-zinc-500 font-bold">LAP</span>
              <span className="text-white font-bold">{leaderLap}</span>
              {totalLaps > 0 && <span className="text-zinc-500">/{totalLaps}</span>}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex rounded-lg bg-zinc-900 p-0.5 border border-zinc-800 text-xs font-mono">
            <button
              onClick={() => setSpeedUnit("km/h")}
              className={`px-2.5 py-1 rounded-md transition-all cursor-pointer ${
                speedUnit === "km/h" ? "bg-red-600 text-white font-bold shadow-xs" : "text-zinc-400 hover:text-white"
              }`}
            >
              KM/H
            </button>
            <button
              onClick={() => setSpeedUnit("mph")}
              className={`px-2.5 py-1 rounded-md transition-all cursor-pointer ${
                speedUnit === "mph" ? "bg-red-600 text-white font-bold shadow-xs" : "text-zinc-400 hover:text-white"
              }`}
            >
              MPH
            </button>
          </div>

          <div className="flex rounded-lg bg-zinc-900 p-0.5 border border-zinc-800 text-xs font-mono">
            <button
              onClick={() => setActiveTab("cockpit")}
              className={`px-3 py-1 rounded-md flex items-center gap-1.5 transition-all cursor-pointer ${
                activeTab === "cockpit" ? "bg-zinc-800 text-white font-bold" : "text-zinc-400 hover:text-white"
              }`}
            >
              <Gauge className="w-3.5 h-3.5 text-amber-400" />
              <span className="hidden sm:inline">STANDINGS & COCKPIT</span>
            </button>
            <button
              onClick={() => setActiveTab("grid")}
              className={`px-3 py-1 rounded-md flex items-center gap-1.5 transition-all cursor-pointer ${
                activeTab === "grid" ? "bg-zinc-800 text-white font-bold" : "text-zinc-400 hover:text-white"
              }`}
            >
              <Layers className="w-3.5 h-3.5 text-cyan-400" />
              <span className="hidden sm:inline">TELEMETRY GRID</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 p-4 md:p-6 overflow-y-auto max-w-[1720px] mx-auto w-full flex flex-col gap-6">
        {fastestLapHolder && (
          <div className="px-4 py-2 rounded-xl bg-purple-950/40 border border-purple-500/30 flex items-center justify-between text-xs">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-purple-400 animate-spin" />
              <span className="font-mono font-bold text-purple-300 uppercase tracking-wider">
                SESSION FASTEST LAP:
              </span>
              <span className="font-f1-bold font-bold text-white uppercase">
                {fastestLapHolder.name}
              </span>
              {fastestLapHolder.carNumber && (
                <span className="px-1.5 py-0.2 rounded bg-purple-600 text-white font-mono text-[10px]">
                  #{fastestLapHolder.carNumber}
                </span>
              )}
            </div>
            <span className="font-mono font-black text-purple-400 text-sm">
              {fastestLapHolder.lapTime}
            </span>
          </div>
        )}

        {activeTab === "cockpit" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 flex flex-col gap-3">
              <div className="flex items-center justify-between px-1">
                <span className="font-mono text-xs text-zinc-400 uppercase tracking-widest flex items-center gap-2">
                  <Activity className="w-4 h-4 text-red-500" />
                  LIVE RACE STANDINGS ({sortedCars.length} CARS)
                </span>
                <span className="text-[11px] font-mono text-zinc-500">
                  Click a row to focus cockpit telemetry
                </span>
              </div>

              <div className="overflow-x-auto rounded-xl border border-zinc-800 bg-zinc-950/90 shadow-xl">
                <table className="w-full text-left text-xs font-mono">
                  <thead className="bg-zinc-900/90 text-zinc-400 text-[10px] uppercase tracking-wider border-b border-zinc-800">
                    <tr>
                      <th className="py-2.5 px-3">POS</th>
                      <th className="py-2.5 px-3">#</th>
                      <th className="py-2.5 px-4">DRIVER / TEAM</th>
                      <th className="py-2.5 px-3">SPEED</th>
                      <th className="py-2.5 px-3">GEAR</th>
                      <th className="py-2.5 px-3">GAP</th>
                      <th className="py-2.5 px-3">LAST LAP</th>
                      <th className="py-2.5 px-3 text-right">STATUS</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/60">
                    {sortedCars.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-12 text-center text-zinc-500">
                          Waiting for live cars & telemetry stream...
                        </td>
                      </tr>
                    ) : (
                      sortedCars.map((car) => {
                        const isFocused = focusedCar?.number === car.number;
                        const isLeader = car.position === 1;

                        return (
                          <tr
                            key={car.number}
                            onClick={() => setSelectedCarNum(car.number)}
                            className={`transition-colors cursor-pointer hover:bg-zinc-900/60 ${
                              isFocused ? "bg-red-950/30 ring-1 ring-red-500/50" : ""
                            }`}
                          >
                            <td className="py-2.5 px-3">
                              <div className="flex items-center gap-1.5 font-bold">
                                <span className={isLeader ? "text-amber-400 font-black" : "text-zinc-200"}>
                                  P{car.position}
                                </span>
                                {car.posChange ? (
                                  car.posChange > 0 ? (
                                    <span className="text-emerald-400 text-[10px]">▲</span>
                                  ) : (
                                    <span className="text-red-500 text-[10px]">▼</span>
                                  )
                                ) : null}
                              </div>
                            </td>

                            <td className="py-2.5 px-3">
                              <span
                                className="px-1.5 py-0.5 rounded text-[11px] font-black text-white shadow-xs font-mono"
                                style={{ backgroundColor: car.color || "#E10600" }}
                              >
                                #{car.number}
                              </span>
                            </td>

                            <td className="py-2.5 px-4">
                              <div className="flex items-center gap-2.5">
                                {car.logoUrl && (
                                  <img
                                    src={car.logoUrl}
                                    alt=""
                                    className="w-5 h-5 object-contain rounded bg-zinc-900 p-0.5 border border-zinc-800 shrink-0"
                                    onError={(e) => {
                                      (e.currentTarget as HTMLElement).style.display = "none";
                                    }}
                                  />
                                )}
                                <div className="flex flex-col">
                                  <span className="font-f1-bold font-black text-white uppercase tracking-wider text-xs">
                                    {formatF1Name(car.name)}
                                  </span>
                                  {car.team && (
                                    <span className="text-[10px] text-zinc-500 truncate max-w-[140px]">
                                      {car.team}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </td>

                            <td className="py-2.5 px-3">
                              <span className="font-bold text-zinc-100">
                                {speedUnit === "mph" ? `${car.speedMph} mph` : `${car.speed} km/h`}
                              </span>
                            </td>

                            <td className="py-2.5 px-3">
                              <span className="px-1.5 py-0.5 rounded bg-zinc-900 border border-zinc-700 text-amber-400 font-black text-[11px]">
                                {car.gear}
                              </span>
                            </td>

                            <td className="py-2.5 px-3">
                              <span className={isLeader ? "text-amber-400 font-bold" : "text-zinc-300"}>
                                {isLeader
                                  ? "LEADER"
                                  : car.lapsBehindLeader >= 1
                                    ? `+${car.lapsBehindLeader}L`
                                    : `+${car.timeDiff.toFixed(1)}s`}
                              </span>
                            </td>

                            <td className="py-2.5 px-3">
                              <span className="text-zinc-300">
                                {car.lastLap ? formatLapTime(car.lastLap) : "--:--.---"}
                              </span>
                            </td>

                            <td className="py-2.5 px-3 text-right">
                              {car.inPit ? (
                                <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-400 border border-amber-500/30 text-[10px] font-bold">
                                  PIT
                                </span>
                              ) : car.isFinished ? (
                                <span className="px-2 py-0.5 rounded bg-zinc-100 text-black font-black text-[10px]">
                                  FIN
                                </span>
                              ) : car.penaltySeconds > 0 ? (
                                <span className="px-2 py-0.5 rounded bg-red-600/20 text-red-400 border border-red-500/30 text-[10px] font-bold">
                                  +{car.penaltySeconds}s
                                </span>
                              ) : (
                                <span
                                  className={`inline-block w-2.5 h-2.5 rounded-full ${
                                    car.sector === 1 ? "bg-red-500" : car.sector === 2 ? "bg-blue-500" : "bg-emerald-500"
                                  }`}
                                  title={`Sector ${car.sector}`}
                                />
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="lg:col-span-5 flex flex-col gap-4 sticky top-20">
              <div className="flex items-center justify-between px-1">
                <span className="font-mono text-xs text-zinc-400 uppercase tracking-widest flex items-center gap-2">
                  <Gauge className="w-4 h-4 text-amber-400" />
                  COCKPIT TELEMETRY INSTRUMENTS
                </span>
                {focusedCar && (
                  <span className="px-2 py-0.5 rounded bg-red-600/20 text-red-400 border border-red-500/30 text-[11px] font-mono font-bold">
                    #{focusedCar.number} {focusedCar.name}
                  </span>
                )}
              </div>

              {focusedCar ? (
                <div className="p-5 rounded-2xl bg-zinc-950/95 border border-zinc-800 shadow-2xl flex flex-col gap-6">
                  <div className="flex items-center justify-between border-b border-zinc-800/80 pb-3">
                    <div className="flex items-center gap-3">
                      <div
                        className="w-10 h-10 rounded-xl flex items-center justify-center font-black text-white text-base shadow-md"
                        style={{ backgroundColor: focusedCar.color || "#E10600" }}
                      >
                        #{focusedCar.number}
                      </div>
                      <div>
                        <div className="font-orbitron font-black text-white text-base uppercase">
                          {focusedCar.name}
                        </div>
                        <div className="text-xs text-zinc-400 font-mono">
                          {focusedCar.team || "Independent"} {focusedCar.carClass ? `• ${focusedCar.carClass}` : ""}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col items-end">
                      <span className="text-[10px] text-zinc-500 font-mono">POSITION</span>
                      <span className="font-f1-bold font-black text-xl text-amber-400">
                        P{focusedCar.position}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <div className="flex justify-between items-center text-[10px] font-mono text-zinc-500 uppercase">
                      <span>REV INDICATOR</span>
                      <span className="text-zinc-300 font-bold">{focusedCar.rpm.toLocaleString()} RPM</span>
                    </div>
                    <div className="grid grid-cols-10 gap-1.5 h-3">
                      {Array.from({ length: 10 }).map((_, i) => {
                        const pct = (i + 1) * 10;
                        const carRpmPct = Math.min(100, (focusedCar.rpm / 12000) * 100);
                        const isActive = carRpmPct >= pct;

                        let colorClass = "bg-zinc-800";
                        if (isActive) {
                          if (i < 4) colorClass = "bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.8)]";
                          else if (i < 7) colorClass = "bg-yellow-400 shadow-[0_0_8px_rgba(250,204,21,0.8)]";
                          else if (i < 9) colorClass = "bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.8)]";
                          else colorClass = "bg-purple-500 animate-pulse shadow-[0_0_12px_rgba(168,85,247,1)]";
                        }

                        return <div key={i} className={`rounded-sm transition-all duration-75 ${colorClass}`} />;
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-12 gap-4 items-center bg-zinc-900/60 p-4 rounded-xl border border-zinc-800/80">
                    <div className="col-span-8 flex flex-col items-center justify-center border-r border-zinc-800/80 pr-2">
                      <div className="font-mono font-black text-6xl text-white tracking-tighter drop-shadow-[0_0_20px_rgba(255,255,255,0.2)]">
                        {speedUnit === "mph" ? focusedCar.speedMph : focusedCar.speed}
                      </div>
                      <span className="font-mono font-bold text-xs tracking-widest text-zinc-400 uppercase mt-1">
                        {speedUnit.toUpperCase()}
                      </span>
                    </div>

                    <div className="col-span-4 flex flex-col items-center justify-center">
                      <span className="text-[10px] font-mono text-zinc-500 uppercase">GEAR</span>
                      <div className="font-orbitron font-black text-5xl text-amber-400 leading-tight">
                        {focusedCar.gear}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4 font-mono text-xs">
                    <div className="flex flex-col gap-1.5 p-3 rounded-xl bg-zinc-900/40 border border-zinc-800">
                      <div className="flex justify-between items-center text-[10px] text-zinc-400 uppercase">
                        <span>THROTTLE</span>
                        <span className="text-emerald-400 font-bold">{focusedCar.throttle}%</span>
                      </div>
                      <div className="h-3 w-full bg-zinc-800 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-emerald-500 transition-all duration-75"
                          style={{ width: `${focusedCar.throttle}%` }}
                        />
                      </div>
                    </div>

                    <div className="flex flex-col gap-1.5 p-3 rounded-xl bg-zinc-900/40 border border-zinc-800">
                      <div className="flex justify-between items-center text-[10px] text-zinc-400 uppercase">
                        <span>BRAKE</span>
                        <span className="text-red-400 font-bold">{focusedCar.brake}%</span>
                      </div>
                      <div className="h-3 w-full bg-zinc-800 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-red-600 transition-all duration-75"
                          style={{ width: `${focusedCar.brake}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-3 font-mono text-center text-xs">
                    <div className="p-2.5 rounded-lg bg-zinc-900/70 border border-zinc-800">
                      <span className="text-[9px] text-zinc-500 block uppercase">LAST LAP</span>
                      <span className="font-bold text-zinc-200 mt-0.5 block">
                        {focusedCar.lastLap ? formatLapTime(focusedCar.lastLap) : "--:--.---"}
                      </span>
                    </div>

                    <div className="p-2.5 rounded-lg bg-zinc-900/70 border border-zinc-800">
                      <span className="text-[9px] text-zinc-500 block uppercase">BEST LAP</span>
                      <span className="font-bold text-amber-400 mt-0.5 block">
                        {focusedCar.bestLap ? formatLapTime(focusedCar.bestLap) : "--:--.---"}
                      </span>
                    </div>

                    <div className="p-2.5 rounded-lg bg-zinc-900/70 border border-zinc-800">
                      <span className="text-[9px] text-zinc-500 block uppercase">STATUS</span>
                      <span className="font-bold text-white mt-0.5 block">
                        {focusedCar.inPit ? (
                          <span className="text-amber-400 font-black">IN PIT</span>
                        ) : focusedCar.hasBlueFlag ? (
                          <span className="text-blue-400 font-black">BLUE FLAG</span>
                        ) : (
                          <span className="text-emerald-400">ON TRACK</span>
                        )}
                      </span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-12 text-center text-zinc-500 border border-dashed border-zinc-800 rounded-2xl">
                  Select a car to view live cockpit telemetry
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === "grid" && (
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs text-zinc-400 uppercase tracking-widest flex items-center gap-2">
                <Layers className="w-4 h-4 text-cyan-400" />
                SIMULTANEOUS DRIVER COCKPIT GRID ({sortedCars.length} CARS)
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {sortedCars.map((car) => (
                <div
                  key={car.number}
                  onClick={() => {
                    setSelectedCarNum(car.number);
                    setActiveTab("cockpit");
                  }}
                  className="p-4 rounded-xl bg-zinc-950/90 border border-zinc-800 hover:border-zinc-700 transition-all cursor-pointer flex flex-col gap-3 shadow-lg group hover:scale-[1.01]"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span
                        className="w-6 h-6 rounded flex items-center justify-center font-bold text-xs text-white"
                        style={{ backgroundColor: car.color || "#E10600" }}
                      >
                        #{car.number}
                      </span>
                      <span className="font-f1-bold font-bold text-white text-xs truncate max-w-[130px]">
                        {formatF1Name(car.name)}
                      </span>
                    </div>
                    <span className="font-f1-bold font-black text-amber-400 text-xs">
                      P{car.position}
                    </span>
                  </div>

                  <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800/80">
                    <div className="flex flex-col">
                      <span className="font-mono font-black text-2xl text-white">
                        {speedUnit === "mph" ? car.speedMph : car.speed}
                      </span>
                      <span className="text-[9px] font-mono text-zinc-500 uppercase">{speedUnit}</span>
                    </div>

                    <div className="flex flex-col items-center">
                      <span className="text-[9px] font-mono text-zinc-500 uppercase">GEAR</span>
                      <span className="font-orbitron font-black text-xl text-amber-400">
                        {car.gear}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col gap-1">
                    <div className="flex justify-between text-[9px] font-mono text-zinc-500">
                      <span>RPM</span>
                      <span>{car.rpm}</span>
                    </div>
                    <div className="h-1.5 w-full bg-zinc-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-amber-400"
                        style={{ width: `${Math.min(100, (car.rpm / 12000) * 100)}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[10px] font-mono text-zinc-400 border-t border-zinc-800/60 pt-2">
                    <span>BEST: {car.bestLap ? formatHudLapTime(car.bestLap) : "—"}</span>
                    {car.inPit ? (
                      <span className="text-amber-400 font-bold">PIT</span>
                    ) : (
                      <span className="text-emerald-400 font-bold">TRACK</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
