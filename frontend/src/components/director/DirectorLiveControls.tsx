import React from "react";
import { Eye, EyeOff, Play, Tv, Car } from "lucide-react";
import { ActionButton, EmptyState, PanelCard } from "../ui/Primitives";

export interface DirectorDriverItem {
  number: number;
  name: string;
  team?: string;
  color: string;
}

interface DirectorLiveControlsProps {
  graphicsActive: boolean;
  broadcastFocus: number | null;
  drivers: DirectorDriverItem[];
  onToggleGraphics: () => void;
  onResumeAuto: () => void;
  onSetFocus: (carNumber: number) => void;
}

export const DirectorLiveControls: React.FC<DirectorLiveControlsProps> = ({
  graphicsActive,
  broadcastFocus,
  drivers,
  onToggleGraphics,
  onResumeAuto,
  onSetFocus,
}) => (
  <div className="flex flex-col gap-4">
    {/* Master Broadcast Graphics (Clean Feed) */}
    <PanelCard
      testId="panel-master-graphics"
      title="Grafis Siaran Utama"
      subtitle="Sembunyikan seluruh overlay OBS untuk rekaman Clean Feed"
      icon={<Eye className="w-4 h-4" />}
      headerRight={
        <span
          data-testid="graphics-status-badge"
          className={`text-xs font-mono font-semibold ${
            graphicsActive ? "text-emerald-400" : "text-red-400"
          }`}
        >
          {graphicsActive ? "GRAFIS AKTIF" : "CLEAN FEED"}
        </span>
      }
      bodyClassName="gap-3"
    >
      <ActionButton
        data-testid="btn-toggle-graphics"
        variant={graphicsActive ? "secondary" : "primary"}
        size="lg"
        fullWidth
        onClick={onToggleGraphics}
        className="font-orbitron tracking-wide"
      >
        {graphicsActive ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        <span>{graphicsActive ? "Aktifkan Clean Feed (Sembunyikan)" : "Tampilkan Grafis Overlay"}</span>
      </ActionButton>
    </PanelCard>

    {/* Autonomous Director & Telemetry Focus Override */}
    <PanelCard
      testId="panel-focus-override"
      title="Sutradara Otomatis & Fokus Kokpit"
      subtitle="Biarkan sistem memilih kamera otomatis atau kunci ke satu mobil"
      icon={<Tv className="w-4 h-4" />}
      headerRight={
        <div data-testid="broadcast-status-badge">
          {broadcastFocus ? (
            <span className="text-xs font-mono font-semibold text-amber-400 tabular-nums">
              MANUAL #{broadcastFocus}
            </span>
          ) : (
            <span className="text-xs font-mono font-semibold text-emerald-400">
              OTOMATIS
            </span>
          )}
        </div>
      }
      className="flex-1"
      bodyClassName="gap-4"
    >
      <ActionButton
        data-testid="btn-resume-auto"
        variant={broadcastFocus ? "primary" : "secondary"}
        size="lg"
        fullWidth
        onClick={onResumeAuto}
        className="font-orbitron tracking-wide"
      >
        <Play className="w-4 h-4 fill-current" />
        <span>Lanjutkan Mode Otomatis</span>
      </ActionButton>

      <div className="flex flex-col gap-2 flex-1">
        <div className="flex items-center justify-between text-[11px] text-slate-400">
          <span>Kunci Fokus Telemetri Mobil</span>
          <span className="font-mono tabular-nums">{drivers.length} mobil</span>
        </div>

        {drivers.length === 0 ? (
          <div className="flex-1 flex items-center">
            <EmptyState
              compact
              icon={<Car className="w-5 h-5" />}
              title="Belum ada mobil di lintasan"
              description="Daftar pilihan fokus telemetri akan muncul otomatis setelah pembalap masuk ke sesi balap."
            />
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-72 overflow-y-auto pr-1">
            {drivers.map((d) => {
              const isSelected = broadcastFocus === d.number;
              return (
                <button
                  key={d.number}
                  type="button"
                  data-testid={`btn-focus-car-${d.number}`}
                  aria-pressed={isSelected}
                  onClick={() => onSetFocus(d.number)}
                  className={`py-2 px-2.5 rounded-lg text-xs flex items-center justify-between gap-2 transition-colors border cursor-pointer tabular-nums ${
                    isSelected
                      ? "bg-amber-500/15 text-amber-300 border-amber-500 font-bold"
                      : "bg-[#161D29] hover:bg-[#1C2534] text-slate-200 border-[#273244] hover:border-[#384760]"
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5 font-mono font-bold shrink-0">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: d.color }}
                    />
                    #{d.number}
                  </span>
                  <span className="text-[11px] text-slate-400 truncate">
                    {d.name.split(" ").pop()}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </PanelCard>
  </div>
);
