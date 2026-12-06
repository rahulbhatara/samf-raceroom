import React from "react";
import { Flag, Play, CheckCircle2, OctagonAlert } from "lucide-react";
import { useRaceStore } from "../../stores/raceStore";
import { api } from "../../services/api";
import type { FlagsState } from "../../types/race";
import { ActionButton, PanelCard } from "../ui/Primitives";

interface FlagButtonConfig {
  key: keyof FlagsState;
  apiName: string;
  label: string;
  activeClass: string;
}

const FLAG_BUTTONS: FlagButtonConfig[] = [
  { key: "sector_1", apiName: "sector_1", label: "Kuning S1", activeClass: "bg-yellow-400 text-[#0A0D12] border-yellow-300 font-bold" },
  { key: "sector_2", apiName: "sector_2", label: "Kuning S2", activeClass: "bg-yellow-400 text-[#0A0D12] border-yellow-300 font-bold" },
  { key: "sector_3", apiName: "sector_3", label: "Kuning S3", activeClass: "bg-yellow-400 text-[#0A0D12] border-yellow-300 font-bold" },
  { key: "yellow_flag", apiName: "yellow_flag", label: "Kuning Penuh", activeClass: "bg-yellow-400 text-[#0A0D12] border-yellow-300 font-bold" },
  { key: "safety_car", apiName: "safety_car", label: "Safety Car", activeClass: "bg-amber-400 text-[#0A0D12] border-amber-300 font-bold" },
  { key: "sc_ending", apiName: "sc_ending", label: "SC Berakhir", activeClass: "bg-orange-500 text-white border-orange-400 font-bold" },
  { key: "red_flag", apiName: "red_flag", label: "Bendera Merah", activeClass: "bg-red-600 text-white border-red-500 font-bold" },
  { key: "formation_lap", apiName: "formation_lap", label: "Formasi", activeClass: "bg-slate-200 text-[#0A0D12] border-white font-bold" },
];

const INACTIVE_FLAG_CLASS =
  "bg-[#161D29] text-slate-300 border-[#273244] hover:text-white hover:border-[#384760] hover:bg-[#1C2534]";

export const FlagControlPanel: React.FC = () => {
  const flags = useRaceStore((s) => s.flags);
  const setActiveModal = useRaceStore((s) => s.setActiveModal);
  const addToast = useRaceStore((s) => s.addToast);

  const toggleFlag = async (flagName: string, label: string, currentValue: boolean) => {
    try {
      const nextValue = !currentValue;
      const res = await api.setFlag(flagName, nextValue);
      if (res && res.flags) {
        useRaceStore.getState().setRaceData({ flags: res.flags });
      }
      addToast(
        `${label}: ${nextValue ? "Aktif" : "Nonaktif"}`,
        nextValue ? "success" : "info"
      );
    } catch {
      addToast(`Gagal memperbarui ${label}`, "error");
    }
  };

  const handleToggleGreen = () => toggleFlag("green_flag", "Bendera Hijau", flags.green);

  const handleStartSequence = async () => {
    try {
      await api.startSequence();
      addToast("Urutan lampu start dimulai.", "warning");
    } catch {
      addToast("Gagal memulai urutan start.", "error");
    }
  };

  const isYellowActive = flags.yellow_flag || flags.sector_1 || flags.sector_2 || flags.sector_3;
  const isScActive = flags.safety_car || flags.sc_ending;

  return (
    <PanelCard
      testId="flag-control-panel"
      title="Kendali Bendera & Sesi"
      icon={<Flag className="w-4 h-4" />}
      headerRight={
        <div className="flex items-center gap-3 text-[11px] font-mono tabular-nums">
          <span className="inline-flex items-center gap-1.5">
            <span
              data-testid="dot-green"
              className={`w-2 h-2 rounded-full ${flags.green ? "bg-emerald-400" : "bg-slate-700"}`}
            />
            <span className={flags.green ? "text-emerald-400 font-semibold" : "text-slate-500"}>Hijau</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              data-testid="dot-yellow"
              className={`w-2 h-2 rounded-full ${isYellowActive ? "bg-yellow-400" : "bg-slate-700"}`}
            />
            <span className={isYellowActive ? "text-yellow-400 font-semibold" : "text-slate-500"}>Kuning</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              data-testid="dot-sc"
              className={`w-2 h-2 rounded-full ${isScActive ? "bg-orange-400" : "bg-slate-700"}`}
            />
            <span className={isScActive ? "text-orange-400 font-semibold" : "text-slate-500"}>SC</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              data-testid="dot-red"
              className={`w-2 h-2 rounded-full ${flags.red_flag ? "bg-red-500" : "bg-slate-700"}`}
            />
            <span className={flags.red_flag ? "text-red-400 font-semibold" : "text-slate-500"}>Merah</span>
          </span>
        </div>
      }
      className="h-full select-none"
      bodyClassName="gap-3"
    >
      {/* Primary Race Sequence Actions */}
      <div className="grid grid-cols-3 gap-2">
        <ActionButton
          data-testid="btn-start-sequence"
          variant="primary"
          size="md"
          onClick={handleStartSequence}
        >
          <Play className="w-3.5 h-3.5 fill-current" />
          <span>Mulai Start</span>
        </ActionButton>

        <ActionButton
          data-testid="btn-green"
          variant={flags.green ? "success" : "secondary"}
          size="md"
          onClick={handleToggleGreen}
        >
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>Bendera Hijau</span>
        </ActionButton>

        <ActionButton
          data-testid="btn-end-race"
          variant="danger"
          size="md"
          onClick={() => setActiveModal("confirmEnd")}
        >
          <OctagonAlert className="w-3.5 h-3.5" />
          <span>Akhiri Balap</span>
        </ActionButton>
      </div>

      {/* Track Directive Flags Grid (4x2) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2.5 border-t border-[#1E2736]">
        {FLAG_BUTTONS.map((btn) => {
          const isActive = Boolean(flags[btn.key]);
          return (
            <button
              key={btn.apiName}
              type="button"
              data-testid={`btn-${btn.apiName}`}
              aria-pressed={isActive}
              onClick={() => toggleFlag(btn.apiName, btn.label, isActive)}
              className={`h-9 px-2.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors border cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/60 ${
                isActive ? btn.activeClass : INACTIVE_FLAG_CLASS
              }`}
            >
              {btn.label}
            </button>
          );
        })}
      </div>
    </PanelCard>
  );
};
