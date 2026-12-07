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
    title="Telemetry Grid"
    icon={<Layers className="w-4 h-4" strokeWidth={1.75} />}
    headerRight={
      <span className="text-[11px] font-mono text-slate-400 tabular-nums">
        {cars.length} cars
      </span>
    }
  >
    {cars.length === 0 ? (
      <EmptyState
        compact
        icon={<Layers className="w-5 h-5" strokeWidth={1.75} />}
        title="No active telemetry"
      />
    ) : (
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 tabular-nums">
        {cars.map((car) => (
          <button
            key={car.number}
            type="button"
            onClick={() => onFocusCar(car.number)}
            className="text-left p-3 rounded-md bg-[#171C26] border border-[#2A3242] hover:border-amber-500/60 hover:bg-[#1E2533] transition-colors cursor-pointer flex flex-col gap-2.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/60"
          >
            <div className="flex items-center justify-between gap-2 w-full">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="px-1.5 py-0.5 rounded font-mono font-bold text-xs text-white shrink-0"
                  style={{ backgroundColor: car.color || "#F59E0B" }}
                >
                  #{car.number}
                </span>
                <span className="font-f1-bold text-xs text-[#F1F5F9] truncate">
                  {formatF1Name(car.name)}
                </span>
              </div>
              <span className="font-f1-bold text-amber-400 text-xs shrink-0">
                P{car.position}
              </span>
            </div>

            <div className="flex items-center justify-between px-2.5 py-2 rounded bg-[#090B0E] border border-[#1E2430] w-full">
              <div>
                <div className="font-mono font-bold text-2xl text-[#F1F5F9]">
                  {speedUnit === "mph" ? car.speedMph : car.speed}
                </div>
                <div className="text-[10px] font-mono text-slate-500 uppercase">{speedUnit}</div>
              </div>

              <div className="text-center">
                <div className="text-[10px] font-mono text-slate-500 uppercase">Gear</div>
                <div className="font-orbitron font-bold text-xl text-amber-400">{car.gear}</div>
              </div>
            </div>

            <div className="flex flex-col gap-1 w-full">
              <div className="flex justify-between text-[10px] font-mono text-slate-400">
                <span>RPM</span>
                <span>{car.rpm.toLocaleString()}</span>
              </div>
              <div className="h-1.5 w-full bg-[#090B0E] rounded-full overflow-hidden">
                <div
                  className="h-full bg-amber-400"
                  style={{ width: `${Math.min(100, (car.rpm / 12000) * 100)}%` }}
                />
              </div>
            </div>

            <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 border-t border-[#1E2430] pt-2 w-full">
              <span>Best: {car.bestLap ? formatHudLapTime(car.bestLap) : "—"}</span>
              {car.inPit ? (
                <span className="text-amber-400 font-bold">PIT</span>
              ) : (
                <span className="text-emerald-400 font-bold">TRACK</span>
              )}
            </div>
          </button>
        ))}
      </div>
    )}
  </PanelCard>
);
