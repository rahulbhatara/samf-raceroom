import React from "react";
import { Layers } from "lucide-react";
import { formatHudLapTime, formatF1Name } from "../../utils/formatters";
import type { LiveCarTelemetry } from "./StandingsTable";
import { EmptyState, PanelCard } from "../ui/Primitives";

interface TelemetryGridViewProps {
  cars: LiveCarTelemetry[];
  speedUnit: "km/h" | "mph";
  onFocusCar: (carNumber: number) => void;
}

export const TelemetryGridView: React.FC<TelemetryGridViewProps> = ({
  cars,
  speedUnit,
  onFocusCar,
}) => (
  <PanelCard
    title="Grid Telemetri Multi-Mobil"
    subtitle="Pantau kecepatan, gigi, dan RPM seluruh mobil secara bersamaan"
    icon={<Layers className="w-4 h-4" />}
    headerRight={
      <span className="text-xs font-mono text-slate-400 tabular-nums">
        {cars.length} mobil
      </span>
    }
  >
    {cars.length === 0 ? (
      <EmptyState
        icon={<Layers className="w-5 h-5" />}
        title="Belum ada kartu telemetri aktif"
        description="Kartu telemetri setiap mobil akan muncul di grid ini secara otomatis begitu sesi balap dimulai."
      />
    ) : (
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5 tabular-nums">
        {cars.map((car) => (
          <button
            key={car.number}
            type="button"
            onClick={() => onFocusCar(car.number)}
            className="text-left p-3.5 rounded-xl bg-[#161D29] border border-[#273244] hover:border-amber-500/50 hover:bg-[#1C2534] transition-colors cursor-pointer flex flex-col gap-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/60"
          >
            <div className="flex items-center justify-between gap-2 w-full">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="px-1.5 py-0.5 rounded font-mono font-bold text-xs text-white shrink-0"
                  style={{ backgroundColor: car.color || "#F59E0B" }}
                >
                  #{car.number}
                </span>
                <span className="font-f1-bold text-xs text-[#F3F6FA] truncate">
                  {formatF1Name(car.name)}
                </span>
              </div>
              <span className="font-f1-bold text-amber-400 text-xs shrink-0">
                P{car.position}
              </span>
            </div>

            <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-[#0E131B] border border-[#1E2736] w-full">
              <div>
                <div className="font-mono font-bold text-2xl text-[#F3F6FA]">
                  {speedUnit === "mph" ? car.speedMph : car.speed}
                </div>
                <div className="text-[10px] font-mono text-slate-500 uppercase">{speedUnit}</div>
              </div>

              <div className="text-center">
                <div className="text-[10px] font-mono text-slate-500 uppercase">Gigi</div>
                <div className="font-orbitron font-bold text-xl text-amber-400">{car.gear}</div>
              </div>
            </div>

            <div className="flex flex-col gap-1 w-full">
              <div className="flex justify-between text-[10px] font-mono text-slate-400">
                <span>RPM</span>
                <span>{car.rpm.toLocaleString()}</span>
              </div>
              <div className="h-1.5 w-full bg-[#0E131B] rounded-full overflow-hidden">
                <div
                  className="h-full bg-amber-400"
                  style={{ width: `${Math.min(100, (car.rpm / 12000) * 100)}%` }}
                />
              </div>
            </div>

            <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 border-t border-[#1E2736] pt-2 w-full">
              <span>Terbaik: {car.bestLap ? formatHudLapTime(car.bestLap) : "—"}</span>
              {car.inPit ? (
                <span className="text-amber-400 font-bold">PIT</span>
              ) : (
                <span className="text-emerald-400 font-bold">TREK</span>
              )}
            </div>
          </button>
        ))}
      </div>
    )}
  </PanelCard>
);
