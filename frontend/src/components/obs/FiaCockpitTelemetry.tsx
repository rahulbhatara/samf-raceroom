import React from "react";
import { useTelemetryLerp, RawTelemetryInput } from "./useTelemetryLerp";
import { getTeamLogo } from "../../config/cdn";

interface FiaCockpitTelemetryProps {
  driver: {
    number: number;
    name: string;
    team: string;
    color: string;
    teamLogoUrl?: string;
    position?: number;
    gap?: number;
  } | null;
  rawTelemetry: RawTelemetryInput;
}

export const FiaCockpitTelemetry: React.FC<FiaCockpitTelemetryProps> = ({
  driver,
  rawTelemetry,
}) => {
  const smoothed = useTelemetryLerp(rawTelemetry);

  const teamColor = driver?.color || "#E10600";
  const driverName = driver?.name || "FOCUS DRIVER";
  const driverNumber = driver?.number ?? 1;
  const teamName = driver?.team || "MOTORSPORT";
  const position = driver?.position ?? 1;

  const isRedline = smoothed.rpm >= 0.92;
  const rpmPercent = Math.min(100, Math.max(0, Math.round(smoothed.rpm * 100)));

  return (
    <div
      data-testid="fia-cockpit-telemetry"
      className="flex flex-col select-none text-white pointer-events-none w-[240px] rounded-lg overflow-hidden border border-white/10 bg-zinc-950/85 backdrop-blur-md shadow-2xl transition-all duration-200"
      style={{
        fontFamily: "'Formula1 Regular', 'Formula1', 'Barlow', system-ui, sans-serif",
      }}
    >
      {/* Top Accent Line (Team Color Gradient) */}
      <div
        className="h-[3px] w-full"
        style={{
          background: `linear-gradient(90deg, ${teamColor} 0%, ${teamColor} 65%, rgba(255, 255, 255, 0.25) 100%)`,
        }}
      />

      {/* Driver Header Row (No Avatar) */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-white/5 bg-white/[0.02]">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="px-1.5 py-0.5 rounded text-[10px] font-black font-mono shadow-xs text-white shrink-0"
            style={{ backgroundColor: teamColor }}
          >
            #{driverNumber}
          </span>
          <div className="flex flex-col min-w-0">
            <span className="font-extrabold text-xs tracking-wide text-zinc-100 uppercase truncate leading-tight">
              {driverName}
            </span>
            <div className="flex items-center gap-1.5 mt-0.5">
              {getTeamLogo(teamName, driver?.teamLogoUrl) && (
                <img
                  src={getTeamLogo(teamName, driver?.teamLogoUrl)}
                  alt=""
                  className="h-3 max-w-[26px] object-contain shrink-0 filter drop-shadow-xs"
                  onError={(e) => {
                    (e.currentTarget as HTMLElement).style.display = "none";
                  }}
                />
              )}
              <span className="text-[9px] font-semibold tracking-wider text-zinc-400 uppercase font-mono truncate">
                {teamName}
              </span>
            </div>
          </div>
        </div>

        {/* Position Pill */}
        <div className="flex items-center gap-1 shrink-0 ml-2">
          <span className="text-[8px] font-mono text-zinc-500 uppercase">POS</span>
          <span className="text-xs font-black text-amber-400 font-mono tracking-tight px-1.5 py-0.5 rounded bg-amber-400/10 border border-amber-400/20">
            P{position}
          </span>
        </div>
      </div>

      {/* Main Telemetry Cluster (Gear & Speed) */}
      <div className="px-3 pt-2.5 pb-2 flex items-center justify-between gap-2">
        {/* Gear Cluster */}
        <div className="flex items-center gap-2">
          <div
            className={`w-10 h-10 rounded-md flex items-center justify-center border transition-all duration-100 ${
              isRedline
                ? "bg-purple-600/30 border-purple-400 shadow-[0_0_12px_rgba(168,85,247,0.5)] animate-pulse"
                : "bg-zinc-900/90 border-white/10"
            }`}
          >
            <span
              className={`text-2xl font-black font-mono leading-none ${
                isRedline ? "text-purple-300" : "text-white"
              }`}
            >
              {smoothed.gear}
            </span>
          </div>
          <div className="flex flex-col">
            <span className="text-[8px] font-mono font-bold text-zinc-500 uppercase tracking-wider">
              GEAR
            </span>
            <span
              className={`text-[8px] font-mono font-bold uppercase ${
                isRedline ? "text-purple-400 animate-pulse" : "text-zinc-400"
              }`}
            >
              {isRedline ? "SHIFT" : "ENGAGED"}
            </span>
          </div>
        </div>

        {/* Speed Readout */}
        <div className="flex flex-col items-end">
          <div className="flex items-baseline gap-1">
            <span className="text-3xl font-black tracking-tight text-white font-mono leading-none">
              {smoothed.speed}
            </span>
            <span className="text-[9px] font-bold text-zinc-400 font-mono tracking-widest uppercase">
              MPH
            </span>
          </div>
          <span className="text-[8px] font-mono text-zinc-500 uppercase tracking-widest mt-0.5">
            SPEED
          </span>
        </div>
      </div>

      {/* Precision Tachometer (Linear RPM Meter) */}
      <div className="px-3 pb-2.5 pt-0.5">
        <div className="flex items-center justify-between text-[8px] font-mono font-semibold text-zinc-400 mb-1">
          <span className="tracking-wider">RPM</span>
          <span className={isRedline ? "text-purple-400 font-bold animate-pulse" : "text-zinc-500"}>
            {rpmPercent}%
          </span>
        </div>
        <div className="relative h-1.5 w-full rounded-full bg-zinc-900/90 border border-white/10 overflow-hidden p-[0.5px]">
          {/* Smooth RPM Fill */}
          <div
            className={`h-full rounded-full transition-[width] duration-75 ${
              isRedline
                ? "bg-gradient-to-r from-amber-400 via-rose-500 to-purple-500 shadow-[0_0_8px_rgba(168,85,247,0.8)]"
                : "bg-gradient-to-r from-emerald-500 via-emerald-400 to-amber-400"
            }`}
            style={{ width: `${rpmPercent}%` }}
          />
        </div>
      </div>
    </div>
  );
};
