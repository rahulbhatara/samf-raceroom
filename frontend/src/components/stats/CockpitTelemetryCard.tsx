import React from "react";
import { Gauge } from "lucide-react";
import { formatLapTime } from "../../utils/formatters";
import type { LiveCarTelemetry } from "./StandingsTable";
import { EmptyState, PanelCard } from "../ui/Primitives";

interface CockpitTelemetryCardProps {
  car: LiveCarTelemetry | null;
  speedUnit: "km/h" | "mph";
}

export const CockpitTelemetryCard: React.FC<CockpitTelemetryCardProps> = ({ car, speedUnit }) => (
  <PanelCard
    title="Cockpit"
    icon={<Gauge className="w-4 h-4" strokeWidth={1.75} />}
    headerRight={
      car ? (
        <span className="text-[11px] font-mono font-semibold text-amber-400 tabular-nums truncate max-w-[180px]">
          #{car.number} {car.name}
        </span>
      ) : undefined
    }
    bodyClassName="gap-4"
  >
    {!car ? (
      <EmptyState
        compact
        icon={<Gauge className="w-5 h-5" strokeWidth={1.75} />}
        title="No car selected"
      />
    ) : (
      <>
        {/* Driver Header */}
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-[#1E2430]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-9 h-9 rounded-md flex items-center justify-center font-f1-bold text-sm text-white shrink-0 tabular-nums"
              style={{ backgroundColor: car.color || "#F59E0B" }}
            >
              #{car.number}
            </div>
            <div className="min-w-0">
              <div className="font-orbitron font-bold text-sm text-[#F1F5F9] uppercase truncate">
                {car.name}
              </div>
              <div className="text-xs text-slate-400 truncate mt-0.5">
                {car.team || "Independent"}
                {car.carClass ? ` · ${car.carClass}` : ""}
              </div>
            </div>
          </div>

          <div className="text-right shrink-0 tabular-nums">
            <div className="text-[10px] text-slate-500 uppercase">Pos</div>
            <div className="font-f1-bold text-xl text-amber-400">P{car.position}</div>
          </div>
        </div>

        {/* RPM Indicator */}
        <div className="flex flex-col gap-1.5 tabular-nums">
          <div className="flex justify-between items-center text-[11px] font-mono text-slate-400">
            <span>RPM</span>
            <span className="text-slate-100 font-bold">{car.rpm.toLocaleString()}</span>
          </div>
          <div className="grid grid-cols-10 gap-1 h-2.5">
            {Array.from({ length: 10 }).map((_, i) => {
              const pct = (i + 1) * 10;
              const carRpmPct = Math.min(100, (car.rpm / 12000) * 100);
              const isActive = carRpmPct >= pct;

              let colorClass = "bg-[#171C26]";
              if (isActive) {
                if (i < 4) colorClass = "bg-emerald-500";
                else if (i < 7) colorClass = "bg-yellow-400";
                else if (i < 9) colorClass = "bg-red-500";
                else colorClass = "bg-purple-500";
              }

              return <div key={i} className={`rounded-sm transition-colors duration-75 ${colorClass}`} />;
            })}
          </div>
        </div>

        {/* Speed & Gear Instrument Block */}
        <div className="grid grid-cols-12 gap-3 items-center bg-[#090B0E] p-3.5 rounded-md border border-[#1E2430] tabular-nums">
          <div className="col-span-8 flex flex-col items-center justify-center border-r border-[#1E2430] pr-3">
            <div className="font-mono font-bold text-5xl text-[#F1F5F9] tracking-tight">
              {speedUnit === "mph" ? car.speedMph : car.speed}
            </div>
            <span className="font-mono text-[11px] tracking-widest text-slate-400 uppercase mt-0.5">
              {speedUnit}
            </span>
          </div>

          <div className="col-span-4 flex flex-col items-center justify-center">
            <span className="text-[10px] font-mono text-slate-500 uppercase">Gear</span>
            <div className="font-orbitron font-bold text-4xl text-amber-400 leading-tight mt-0.5">
              {car.gear}
            </div>
          </div>
        </div>

        {/* Pedal Telemetry */}
        <div className="grid grid-cols-2 gap-2.5 tabular-nums">
          <div className="flex flex-col gap-1.5 p-2.5 rounded-md bg-[#090B0E] border border-[#1E2430]">
            <div className="flex justify-between items-center text-[11px] font-mono">
              <span className="text-slate-400">Throttle</span>
              <span className="text-emerald-400 font-bold">{car.throttle}%</span>
            </div>
            <div className="h-2 w-full bg-[#171C26] rounded-full overflow-hidden">
              <div
                className="h-full bg-emerald-500 transition-all duration-75"
                style={{ width: `${car.throttle}%` }}
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5 p-2.5 rounded-md bg-[#090B0E] border border-[#1E2430]">
            <div className="flex justify-between items-center text-[11px] font-mono">
              <span className="text-slate-400">Brake</span>
              <span className="text-red-400 font-bold">{car.brake}%</span>
            </div>
            <div className="h-2 w-full bg-[#171C26] rounded-full overflow-hidden">
              <div
                className="h-full bg-red-500 transition-all duration-75"
                style={{ width: `${car.brake}%` }}
              />
            </div>
          </div>
        </div>

        {/* Lap Summary */}
        <div className="grid grid-cols-3 gap-2 text-center tabular-nums">
          <div className="p-2 rounded-md bg-[#090B0E] border border-[#1E2430]">
            <span className="text-[10px] text-slate-500 block">Last Lap</span>
            <span className="font-mono text-xs font-semibold text-slate-200 mt-0.5 block">
              {car.lastLap ? formatLapTime(car.lastLap) : "--:--.---"}
            </span>
          </div>

          <div className="p-2 rounded-md bg-[#090B0E] border border-[#1E2430]">
            <span className="text-[10px] text-slate-500 block">Best Lap</span>
            <span className="font-mono text-xs font-semibold text-amber-400 mt-0.5 block">
              {car.bestLap ? formatLapTime(car.bestLap) : "--:--.---"}
            </span>
          </div>

          <div className="p-2 rounded-md bg-[#090B0E] border border-[#1E2430]">
            <span className="text-[10px] text-slate-500 block">Status</span>
            <span className="font-mono text-xs font-semibold mt-0.5 block">
              {car.inPit ? (
                <span className="text-amber-400">IN PIT</span>
              ) : car.hasBlueFlag ? (
                <span className="text-blue-400">BLUE FLAG</span>
              ) : (
                <span className="text-emerald-400">ON TRACK</span>
              )}
            </span>
          </div>
        </div>
      </>
    )}
  </PanelCard>
);
