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
    title="Instrumen Kokpit"
    icon={<Gauge className="w-4 h-4" />}
    headerRight={
      car ? (
        <span className="text-xs font-mono font-semibold text-amber-400 tabular-nums truncate max-w-[180px]">
          #{car.number} {car.name}
        </span>
      ) : undefined
    }
    bodyClassName="gap-5"
  >
    {!car ? (
      <EmptyState
        icon={<Gauge className="w-5 h-5" />}
        title="Belum ada mobil terpantau"
        description="Instrumen kecepatan, RPM, gigi transmisi, pedal gas/rem, serta waktu lap akan muncul otomatis saat mobil aktif di lintasan."
      />
    ) : (
      <>
        {/* Driver Header */}
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-[#1E2736]">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-10 h-10 rounded-lg flex items-center justify-center font-f1-bold text-sm text-white shrink-0 tabular-nums"
              style={{ backgroundColor: car.color || "#F59E0B" }}
            >
              #{car.number}
            </div>
            <div className="min-w-0">
              <div className="font-orbitron font-bold text-sm text-[#F3F6FA] uppercase truncate">
                {car.name}
              </div>
              <div className="text-xs text-slate-400 truncate mt-0.5">
                {car.team || "Independen"}
                {car.carClass ? ` · ${car.carClass}` : ""}
              </div>
            </div>
          </div>

          <div className="text-right shrink-0 tabular-nums">
            <div className="text-[10px] text-slate-500 uppercase">Posisi</div>
            <div className="font-f1-bold text-xl text-amber-400">P{car.position}</div>
          </div>
        </div>

        {/* RPM Indicator */}
        <div className="flex flex-col gap-1.5 tabular-nums">
          <div className="flex justify-between items-center text-[11px] font-mono text-slate-400">
            <span>Putaran Mesin (RPM)</span>
            <span className="text-slate-100 font-bold">{car.rpm.toLocaleString()} RPM</span>
          </div>
          <div className="grid grid-cols-10 gap-1.5 h-2.5">
            {Array.from({ length: 10 }).map((_, i) => {
              const pct = (i + 1) * 10;
              const carRpmPct = Math.min(100, (car.rpm / 12000) * 100);
              const isActive = carRpmPct >= pct;

              let colorClass = "bg-[#161D29]";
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
        <div className="grid grid-cols-12 gap-4 items-center bg-[#0E131B] p-4 rounded-xl border border-[#1E2736] tabular-nums">
          <div className="col-span-8 flex flex-col items-center justify-center border-r border-[#1E2736] pr-3">
            <div className="font-mono font-bold text-5xl text-[#F3F6FA] tracking-tight">
              {speedUnit === "mph" ? car.speedMph : car.speed}
            </div>
            <span className="font-mono text-[11px] tracking-widest text-slate-400 uppercase mt-1">
              {speedUnit}
            </span>
          </div>

          <div className="col-span-4 flex flex-col items-center justify-center">
            <span className="text-[10px] font-mono text-slate-500 uppercase">Gigi</span>
            <div className="font-orbitron font-bold text-4xl text-amber-400 leading-tight mt-0.5">
              {car.gear}
            </div>
          </div>
        </div>

        {/* Pedal Telemetry */}
        <div className="grid grid-cols-2 gap-3 tabular-nums">
          <div className="flex flex-col gap-1.5 p-3 rounded-lg bg-[#0E131B] border border-[#1E2736]">
            <div className="flex justify-between items-center text-[11px] font-mono">
              <span className="text-slate-400">Gas</span>
              <span className="text-emerald-400 font-bold">{car.throttle}%</span>
            </div>
            <div className="h-2 w-full bg-[#161D29] rounded-full overflow-hidden">
              <div
                className="h-full bg-emerald-500 transition-all duration-75"
                style={{ width: `${car.throttle}%` }}
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5 p-3 rounded-lg bg-[#0E131B] border border-[#1E2736]">
            <div className="flex justify-between items-center text-[11px] font-mono">
              <span className="text-slate-400">Rem</span>
              <span className="text-red-400 font-bold">{car.brake}%</span>
            </div>
            <div className="h-2 w-full bg-[#161D29] rounded-full overflow-hidden">
              <div
                className="h-full bg-red-500 transition-all duration-75"
                style={{ width: `${car.brake}%` }}
              />
            </div>
          </div>
        </div>

        {/* Lap Summary */}
        <div className="grid grid-cols-3 gap-2.5 text-center tabular-nums">
          <div className="p-2.5 rounded-lg bg-[#0E131B] border border-[#1E2736]">
            <span className="text-[10px] text-slate-500 block">Lap Terakhir</span>
            <span className="font-mono text-xs font-semibold text-slate-200 mt-1 block">
              {car.lastLap ? formatLapTime(car.lastLap) : "--:--.---"}
            </span>
          </div>

          <div className="p-2.5 rounded-lg bg-[#0E131B] border border-[#1E2736]">
            <span className="text-[10px] text-slate-500 block">Lap Terbaik</span>
            <span className="font-mono text-xs font-semibold text-amber-400 mt-1 block">
              {car.bestLap ? formatLapTime(car.bestLap) : "--:--.---"}
            </span>
          </div>

          <div className="p-2.5 rounded-lg bg-[#0E131B] border border-[#1E2736]">
            <span className="text-[10px] text-slate-500 block">Status</span>
            <span className="font-mono text-xs font-semibold mt-1 block">
              {car.inPit ? (
                <span className="text-amber-400">DI PIT</span>
              ) : car.hasBlueFlag ? (
                <span className="text-blue-400">BENDERA BIRU</span>
              ) : (
                <span className="text-emerald-400">DI TREK</span>
              )}
            </span>
          </div>
        </div>
      </>
    )}
  </PanelCard>
);
