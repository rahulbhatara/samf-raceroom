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
  { key: "sector_1", apiName: "sector_1", label: "YEL S1", activeClass: "bg-yellow-400 text-[#090B0E] border-yellow-300 font-bold" },
  { key: "sector_2", apiName: "sector_2", label: "YEL S2", activeClass: "bg-yellow-400 text-[#090B0E] border-yellow-300 font-bold" },
  { key: "sector_3", apiName: "sector_3", label: "YEL S3", activeClass: "bg-yellow-400 text-[#090B0E] border-yellow-300 font-bold" },
  { key: "yellow_flag", apiName: "yellow_flag", label: "Full Yellow", activeClass: "bg-yellow-400 text-[#090B0E] border-yellow-300 font-bold" },
  { key: "safety_car", apiName: "safety_car", label: "Safety Car", activeClass: "bg-amber-400 text-[#090B0E] border-amber-300 font-bold" },
  { key: "sc_ending", apiName: "sc_ending", label: "SC In", activeClass: "bg-orange-500 text-white border-orange-400 font-bold" },
  { key: "red_flag", apiName: "red_flag", label: "Red Flag", activeClass: "bg-red-600 text-white border-red-500 font-bold" },
  { key: "formation_lap", apiName: "formation_lap", label: "Formation", activeClass: "bg-slate-200 text-[#090B0E] border-white font-bold" },
];

const INACTIVE_FLAG_CLASS =
  "bg-[#171C26] text-[#CBD5E1] border-[#2A3242] hover:text-white hover:border-[#3A455A] hover:bg-[#1E2533]";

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
        `${label}: ${nextValue ? "ON" : "OFF"}`,
        nextValue ? "success" : "info"
      );
    } catch {
      addToast(`Failed to update ${label}`, "error");
    }
  };

  const handleToggleGreen = () => toggleFlag("green_flag", "Green Flag", flags.green);

  const handleStartSequence = async () => {
    try {
      await api.startSequence();
      addToast("Start sequence initiated", "warning");
    } catch {
      addToast("Start sequence failed", "error");
    }
  };

  const isYellowActive = flags.yellow_flag || flags.sector_1 || flags.sector_2 || flags.sector_3;
  const isScActive = flags.safety_car || flags.sc_ending;

  return (
    <PanelCard
      testId="flag-control-panel"
      title="Flags & Session"
      icon={<Flag strokeWidth={1.75} className="w-3.5 h-3.5" />}
      headerRight={
        <div className="flex items-center gap-2.5 text-[10px] font-mono tabular-nums">
          <span className="inline-flex items-center gap-1">
            <span
              data-testid="dot-green"
              className={`w-1.5 h-1.5 rounded-full ${flags.green ? "bg-emerald-400" : "bg-[#2A3242]"}`}
            />
            <span className={flags.green ? "text-emerald-400 font-bold" : "text-[#64748B]"}>GRN</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <span
              data-testid="dot-yellow"
              className={`w-1.5 h-1.5 rounded-full ${isYellowActive ? "bg-yellow-400" : "bg-[#2A3242]"}`}
            />
            <span className={isYellowActive ? "text-yellow-400 font-bold" : "text-[#64748B]"}>YEL</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <span
              data-testid="dot-sc"
              className={`w-1.5 h-1.5 rounded-full ${isScActive ? "bg-orange-400" : "bg-[#2A3242]"}`}
            />
            <span className={isScActive ? "text-orange-400 font-bold" : "text-[#64748B]"}>SC</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <span
              data-testid="dot-red"
              className={`w-1.5 h-1.5 rounded-full ${flags.red_flag ? "bg-red-500" : "bg-[#2A3242]"}`}
            />
            <span className={flags.red_flag ? "text-red-400 font-bold" : "text-[#64748B]"}>RED</span>
          </span>
        </div>
      }
      className="h-full select-none"
      bodyClassName="gap-2.5"
    >
      {/* Primary Session Controls */}
      <div className="grid grid-cols-3 gap-2">
        <ActionButton
          data-testid="btn-start-sequence"
          variant="primary"
          size="md"
          onClick={handleStartSequence}
        >
          <Play strokeWidth={1.75} className="w-3.5 h-3.5 fill-current" />
          <span>Start</span>
        </ActionButton>

        <ActionButton
          data-testid="btn-green"
          variant={flags.green ? "success" : "secondary"}
          size="md"
          onClick={handleToggleGreen}
        >
          <CheckCircle2 strokeWidth={1.75} className="w-3.5 h-3.5" />
          <span>Green</span>
        </ActionButton>

        <ActionButton
          data-testid="btn-end-race"
          variant="danger"
          size="md"
          onClick={() => setActiveModal("confirmEnd")}
        >
          <OctagonAlert strokeWidth={1.75} className="w-3.5 h-3.5" />
          <span>End Race</span>
        </ActionButton>
      </div>

      {/* Track Directives Matrix */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 pt-2 border-t border-[#1E2430]">
        {FLAG_BUTTONS.map((btn) => {
          const isActive = Boolean(flags[btn.key]);
          return (
            <button
              key={btn.apiName}
              type="button"
              data-testid={`btn-${btn.apiName}`}
              aria-pressed={isActive}
              onClick={() => toggleFlag(btn.apiName, btn.label, isActive)}
              className={`h-8 px-2 rounded-md text-[11px] font-medium whitespace-nowrap transition-colors border cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/60 ${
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
