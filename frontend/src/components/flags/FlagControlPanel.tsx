import React from "react";
import { Flag, Play, CheckCircle2, OctagonAlert } from "lucide-react";
import { useRaceStore } from "../../stores/raceStore";
import { api } from "../../services/api";

import type { FlagsState } from "../../types/race";

interface FlagButtonConfig {
  key: keyof FlagsState;
  apiName: string;
  label: string;
  activeClass: string;
}

const FLAG_BUTTONS: FlagButtonConfig[] = [
  { key: "sector_1", apiName: "sector_1", label: "Sector 1", activeClass: "bg-amber-500 text-black border-amber-400 font-bold" },
  { key: "sector_2", apiName: "sector_2", label: "Sector 2", activeClass: "bg-amber-500 text-black border-amber-400 font-bold" },
  { key: "sector_3", apiName: "sector_3", label: "Sector 3", activeClass: "bg-amber-500 text-black border-amber-400 font-bold" },
  { key: "yellow_flag", apiName: "yellow_flag", label: "Full Yellow", activeClass: "bg-yellow-500 text-black border-yellow-400 font-bold" },
  { key: "safety_car", apiName: "safety_car", label: "Safety Car", activeClass: "bg-amber-500 text-black border-amber-400 font-bold" },
  { key: "sc_ending", apiName: "sc_ending", label: "SC Ending", activeClass: "bg-orange-500 text-white border-orange-400 font-bold" },
  { key: "red_flag", apiName: "red_flag", label: "Red Flag", activeClass: "bg-red-600 text-white border-red-500 font-bold" },
  { key: "formation_lap", apiName: "formation_lap", label: "Formation", activeClass: "bg-zinc-200 text-black border-white font-bold" },
];

const INACTIVE_FLAG_CLASS =
  "bg-zinc-900/80 text-zinc-400 border-zinc-800 hover:text-zinc-200 hover:border-zinc-700 hover:bg-zinc-800/60";

export const FlagControlPanel: React.FC = () => {
  const flags = useRaceStore((s) => s.flags);
  const setActiveModal = useRaceStore((s) => s.setActiveModal);
  const addToast = useRaceStore((s) => s.addToast);

  const toggleFlag = async (flagName: string, currentValue: boolean) => {
    try {
      const nextValue = !currentValue;
      const res = await api.setFlag(flagName, nextValue);
      if (res && res.flags) {
        useRaceStore.getState().setRaceData({ flags: res.flags });
      }
      addToast(
        `${flagName.replace(/_/g, " ").toUpperCase()} ${nextValue ? "ON" : "OFF"}`,
        nextValue ? "success" : "info"
      );
    } catch {
      addToast(`Failed to update ${flagName}`, "error");
    }
  };

  const handleToggleGreen = () => toggleFlag("green_flag", flags.green);

  const handleStartSequence = async () => {
    try {
      await api.startSequence();
      addToast("Start sequence initiated", "warning");
    } catch {
      addToast("Failed to start sequence", "error");
    }
  };

  const isYellowActive = flags.yellow_flag || flags.sector_1 || flags.sector_2 || flags.sector_3;
  const isScActive = flags.safety_car || flags.sc_ending;

  return (
    <div
      data-testid="flag-control-panel"
      className="bg-zinc-900/75 backdrop-blur-md border border-zinc-800/80 rounded-lg p-4 shadow-sm select-none"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-zinc-800/70 pb-2.5 mb-3">
        <div className="flex items-center gap-2">
          <Flag className="w-3.5 h-3.5 text-zinc-400" />
          <h2 className="font-orbitron font-bold text-xs tracking-wider text-zinc-200 uppercase">
            FLAG CONTROL & RACE DIRECTIVES
          </h2>
        </div>
      </div>

      {/* Symmetrical 4-Column x 2-Row Flag Buttons Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-3">
        {FLAG_BUTTONS.map((btn) => {
          const isActive = Boolean(flags[btn.key]);
          return (
            <button
              key={btn.apiName}
              data-testid={`btn-${btn.apiName}`}
              onClick={() => toggleFlag(btn.apiName, isActive)}
              className={`py-2 px-2.5 rounded-md text-xs font-semibold tracking-wide transition-all border cursor-pointer ${
                isActive ? btn.activeClass : INACTIVE_FLAG_CLASS
              }`}
            >
              {btn.label}
            </button>
          );
        })}
      </div>

      {/* Symmetrical Lower Row: 3 Race Actions + 4 Status Indicator Dots */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
        {/* Main Race Controls Action Row */}
        <div className="sm:col-span-7 grid grid-cols-3 gap-2">
          <button
            data-testid="btn-start-sequence"
            onClick={handleStartSequence}
            className="py-2 px-3 rounded-md text-xs font-bold font-orbitron tracking-wider bg-zinc-900 text-zinc-200 border border-zinc-800 hover:bg-zinc-800 hover:border-zinc-700 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Play className="w-3 h-3 fill-current text-zinc-400" />
            <span>START</span>
          </button>

          <button
            data-testid="btn-green"
            onClick={handleToggleGreen}
            className={`py-2 px-3 rounded-md text-xs font-bold font-orbitron tracking-wider transition-colors flex items-center justify-center gap-1.5 border cursor-pointer ${
              flags.green
                ? "bg-emerald-500 text-black border-emerald-400 font-bold"
                : "bg-zinc-900 text-zinc-200 border-zinc-800 hover:border-zinc-700 hover:text-emerald-400 hover:bg-zinc-800"
            }`}
          >
            <CheckCircle2 className="w-3 h-3" />
            <span>GREEN</span>
          </button>

          <button
            data-testid="btn-end-race"
            onClick={() => setActiveModal("confirmEnd")}
            className="py-2 px-3 rounded-md text-xs font-bold font-orbitron tracking-wider bg-zinc-900 text-zinc-400 border border-zinc-800 hover:bg-red-950/30 hover:border-red-500/40 hover:text-red-400 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <OctagonAlert className="w-3 h-3" />
            <span>END</span>
          </button>
        </div>

        {/* 4 Status Indicator Dots */}
        <div className="sm:col-span-5 flex items-center justify-around bg-zinc-950/60 py-2 px-3 rounded-md border border-zinc-800/80 text-xs font-mono">
          <div className="flex items-center gap-1.5">
            <span
              data-testid="dot-green"
              className={`w-2 h-2 rounded-full transition-colors ${
                flags.green
                  ? "bg-emerald-400"
                  : "bg-zinc-700 opacity-40"
              }`}
            />
            <span className={flags.green ? "text-emerald-400 font-semibold" : "text-zinc-500"}>
              Green
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <span
              data-testid="dot-yellow"
              className={`w-2 h-2 rounded-full transition-colors ${
                isYellowActive
                  ? "bg-amber-400"
                  : "bg-zinc-700 opacity-40"
              }`}
            />
            <span className={isYellowActive ? "text-amber-400 font-semibold" : "text-zinc-500"}>
              Yellow
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <span
              data-testid="dot-sc"
              className={`w-2 h-2 rounded-full transition-colors ${
                isScActive
                  ? "bg-orange-400"
                  : "bg-zinc-700 opacity-40"
              }`}
            />
            <span className={isScActive ? "text-orange-400 font-semibold" : "text-zinc-500"}>
              SC
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <span
              data-testid="dot-red"
              className={`w-2 h-2 rounded-full transition-colors ${
                flags.red_flag
                  ? "bg-red-500"
                  : "bg-zinc-700 opacity-40"
              }`}
            />
            <span className={flags.red_flag ? "text-red-400 font-semibold" : "text-zinc-500"}>
              Red
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

