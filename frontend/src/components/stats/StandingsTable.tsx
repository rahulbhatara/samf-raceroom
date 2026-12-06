import React from "react";
import { Activity, Radio } from "lucide-react";
import { formatLapTime, formatF1Name } from "../../utils/formatters";
import { CDN_ICONS } from "../../config/cdn";
import { EmptyState, PanelCard, SafeImage } from "../ui/Primitives";

export interface LiveCarTelemetry {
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

interface StandingsTableProps {
  cars: LiveCarTelemetry[];
  focusedCarNumber: number | null;
  speedUnit: "km/h" | "mph";
  wsConnected: boolean;
  onSelectCar: (carNumber: number) => void;
}

export const StandingsTable: React.FC<StandingsTableProps> = ({
  cars,
  focusedCarNumber,
  speedUnit,
  wsConnected,
  onSelectCar,
}) => (
  <PanelCard
    title="Klasemen Balap Langsung"
    subtitle="Klik baris pembalap untuk memantau telemetri kokpit"
    icon={<Activity className="w-4 h-4" />}
    headerRight={
      <span className="text-xs font-mono text-slate-400 tabular-nums">
        {cars.length} mobil
      </span>
    }
    bodyClassName="p-0"
  >
    {cars.length === 0 ? (
      <div className="p-6">
        <EmptyState
          icon={<Radio className="w-5 h-5" />}
          title={
            wsConnected
              ? "Menunggu pembalap memasuki lintasan"
              : "Menghubungkan ke aliran telemetri langsung..."
          }
          description="Klasemen posisi, jarak antar mobil (GAP), dan catatan waktu lap akan diperbarui secara otomatis saat sesi balap berjalan."
        />
      </div>
    ) : (
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs tabular-nums">
          <thead className="bg-[#0E131B] text-slate-400 text-[11px] font-medium border-b border-[#1E2736]">
            <tr>
              <th className="py-2.5 px-3">POS</th>
              <th className="py-2.5 px-2.5">#</th>
              <th className="py-2.5 px-3">Pembalap / Tim</th>
              <th className="py-2.5 px-3 text-right">Kecepatan</th>
              <th className="py-2.5 px-2.5 text-center">Gigi</th>
              <th className="py-2.5 px-3 text-right">GAP</th>
              <th className="py-2.5 px-3 text-right">Lap Terakhir</th>
              <th className="py-2.5 px-3 text-right">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1E2736]">
            {cars.map((car) => {
              const isFocused = focusedCarNumber === car.number;
              const isLeader = car.position === 1;

              return (
                <tr
                  key={car.number}
                  onClick={() => onSelectCar(car.number)}
                  className={`transition-colors cursor-pointer ${
                    isFocused
                      ? "bg-amber-500/10"
                      : "hover:bg-[#161D29]"
                  }`}
                >
                  <td className="py-2.5 px-3 font-mono font-bold whitespace-nowrap">
                    <span className={isLeader ? "text-amber-400" : "text-slate-200"}>
                      P{car.position}
                    </span>
                    {car.posChange ? (
                      <span
                        className={`ml-1 text-[10px] ${
                          car.posChange > 0 ? "text-emerald-400" : "text-red-400"
                        }`}
                      >
                        {car.posChange > 0 ? "▲" : "▼"}
                      </span>
                    ) : null}
                  </td>

                  <td className="py-2.5 px-2.5 whitespace-nowrap">
                    <span className="inline-flex items-center gap-1.5 font-mono font-bold text-slate-100">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: car.color || "#F59E0B" }}
                      />
                      #{car.number}
                    </span>
                  </td>

                  <td className="py-2.5 px-3">
                    <div className="flex items-center gap-2 min-w-0">
                      {car.logoUrl && (
                        <div className="w-5 h-5 rounded bg-[#0E131B] border border-[#273244] p-0.5 flex items-center justify-center shrink-0">
                          <SafeImage
                            src={car.logoUrl}
                            fallbackSrc={CDN_ICONS.DEFAULT_LOGO}
                            alt=""
                            className="w-full h-full object-contain"
                          />
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="font-f1-bold text-xs text-[#F3F6FA] uppercase truncate">
                          {formatF1Name(car.name)}
                        </div>
                        {car.team && (
                          <div className="text-[10px] text-slate-400 truncate max-w-[140px]">
                            {car.team}
                          </div>
                        )}
                      </div>
                    </div>
                  </td>

                  <td className="py-2.5 px-3 text-right font-mono font-semibold text-slate-100 whitespace-nowrap">
                    {speedUnit === "mph" ? car.speedMph : car.speed}{" "}
                    <span className="text-[10px] text-slate-500 uppercase">{speedUnit}</span>
                  </td>

                  <td className="py-2.5 px-2.5 text-center whitespace-nowrap">
                    <span className="inline-block min-w-6 px-1.5 py-0.5 rounded bg-[#161D29] border border-[#273244] text-amber-400 font-mono font-bold text-[11px]">
                      {car.gear}
                    </span>
                  </td>

                  <td className="py-2.5 px-3 text-right font-mono whitespace-nowrap">
                    <span className={isLeader ? "text-amber-400 font-bold" : "text-slate-300"}>
                      {isLeader
                        ? "PEMIMPIN"
                        : car.lapsBehindLeader >= 1
                          ? `+${car.lapsBehindLeader}L`
                          : `+${car.timeDiff.toFixed(1)}s`}
                    </span>
                  </td>

                  <td className="py-2.5 px-3 text-right font-mono text-slate-300 whitespace-nowrap">
                    {car.lastLap ? formatLapTime(car.lastLap) : "--:--.---"}
                  </td>

                  <td className="py-2.5 px-3 text-right whitespace-nowrap font-mono text-[11px]">
                    {car.inPit ? (
                      <span className="text-amber-400 font-bold">PIT</span>
                    ) : car.isFinished ? (
                      <span className="text-slate-100 font-bold">FIN</span>
                    ) : car.penaltySeconds > 0 ? (
                      <span className="text-red-400 font-bold">+{car.penaltySeconds}s</span>
                    ) : (
                      <span className="text-slate-400">S{car.sector}</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    )}
  </PanelCard>
);
