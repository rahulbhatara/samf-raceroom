import React, { useRef } from "react";
import { Upload, MapPin, RotateCcw, Brush, Timer, Flag, ExternalLink, Tv } from "lucide-react";
import { useRaceStore } from "../../stores/raceStore";
import { api } from "../../services/api";
import { requestConfirmation } from "../../utils/dialog";

export const RaceSessionPanel: React.FC = () => {
  const trackName = useRaceStore((s) => s.trackName);
  const setTrackName = useRaceStore((s) => s.setTrackName);
  const addToast = useRaceStore((s) => s.addToast);
  const sessionMode = useRaceStore((s) => s.sessionMode);
  const setActivePanel = useRaceStore((s) => s.setActivePanel);
  const setCurrentRoute = useRaceStore((s) => s.setCurrentRoute);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (ev) => {
      try {
        const content = ev.target?.result as string;
        const res = await api.uploadTrackDef(content);
        if (res.track_name) {
          setTrackName(res.track_name);
          addToast(`Track loaded: ${res.track_name}`, "success");
        } else {
          addToast(res.error || "Failed to load track", "error");
        }
      } catch (err: any) {
        addToast(err?.message || "Error parsing track definition file", "error");
      }
    };
    reader.readAsText(file);
  };

  const handleSetGrid = async () => {
    try {
      await api.setGrid();
      addToast("Grid positions saved", "success");
    } catch {
      addToast("Failed to set grid", "error");
    }
  };

  const handleRestartRace = () => {
    requestConfirmation({
      title: "RESTART RACE?",
      message: "Restart race? This will reset positions and laps but keep drivers.",
      confirmText: "RESTART",
      variant: "warning",
      onConfirm: async () => {
        try {
          await api.restartRace();
          addToast("Race session restarted", "success");
        } catch {
          addToast("Failed to restart race", "error");
        }
      },
    });
  };

  const handleResetPenalties = () => {
    requestConfirmation({
      title: "RESET ALL PENALTIES?",
      message: "Reset all penalties for all drivers?",
      confirmText: "RESET PENALTIES",
      variant: "danger",
      onConfirm: async () => {
        try {
          await api.resetPenalties();
          addToast("All penalties cleared", "success");
        } catch {
          addToast("Failed to reset penalties", "error");
        }
      },
    });
  };

  return (
    <div data-testid="panel-race" className="flex flex-col gap-6 select-none">
      {/* Track Definition Upload */}
      <div>
        <div className="text-[11px] font-orbitron font-semibold text-zinc-400 tracking-wider mb-2">
          LOAD TRACK DEFINITION
        </div>
        <div className="p-4 bg-zinc-900/60 rounded-xl border border-zinc-800/80 flex flex-col gap-3">
          <input
            type="file"
            ref={fileInputRef}
            data-testid="trackdef-upload"
            accept=".trackdef.json,.json"
            onChange={handleFileUpload}
            className="hidden"
          />

          <button
            data-testid="btn-upload-trackdef"
            onClick={() => fileInputRef.current?.click()}
            className="w-full py-2.5 px-3 rounded-lg border border-dashed border-zinc-700 hover:border-amber-500/60 text-xs font-medium text-zinc-300 hover:text-white flex items-center justify-center gap-2 transition-colors bg-zinc-950/40"
          >
            <Upload className="w-4 h-4 text-amber-400" />
            <span>Select .trackdef.json file</span>
          </button>

          <div data-testid="loaded-track-name" className="text-xs font-mono text-center">
            {trackName ? (
              <span className="text-emerald-400 font-semibold">✅ {trackName}</span>
            ) : (
              <span className="text-zinc-500 italic">No track loaded</span>
            )}
          </div>
        </div>
      </div>

      {/* Session Mode Selector */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <span className="text-[11px] font-orbitron font-semibold text-zinc-400 tracking-wider">
            SESSION MODE
          </span>
          <span className={`px-2 py-0.5 rounded text-[9px] font-f1-bold tracking-widest uppercase border ${
            sessionMode === "qualifying"
              ? "bg-purple-500/20 text-purple-400 border-purple-500/40"
              : sessionMode === "endurance"
              ? "bg-red-500/20 text-red-400 border-red-500/40"
              : "bg-blue-500/20 text-blue-400 border-blue-500/40"
          }`}>
            {sessionMode} MODE
          </span>
        </div>
        <div className="p-3 bg-zinc-900/60 rounded-xl border border-zinc-800/80 flex flex-col gap-2.5">
          <div className="grid grid-cols-2 gap-2">
            <button
              data-testid="btn-mode-qualifying"
              onClick={async () => {
                try {
                  await api.setSessionMode("qualifying");
                  addToast("Qualifying Mode Activated (1200s buffer active)", "success");
                } catch {
                  addToast("Failed to activate qualifying", "error");
                }
              }}
              className={`py-2.5 px-3 rounded-lg text-[11px] font-orbitron font-bold tracking-wider transition-all flex items-center justify-center gap-1.5 cursor-pointer border ${
                sessionMode === "qualifying"
                  ? "bg-purple-600 text-white border-purple-400 shadow-[0_0_12px_rgba(168,85,247,0.3)]"
                  : "bg-purple-950/30 text-purple-300 border-purple-500/30 hover:bg-purple-900/40"
              }`}
            >
              <Timer className="w-3.5 h-3.5" />
              <span>QUALIFYING</span>
            </button>

            <button
              data-testid="btn-mode-sprint"
              onClick={async () => {
                try {
                  await api.setSessionMode("sprint");
                  addToast("Sprint Race Mode Activated", "success");
                } catch {
                  addToast("Failed to activate sprint", "error");
                }
              }}
              className={`py-2.5 px-3 rounded-lg text-[11px] font-orbitron font-bold tracking-wider transition-all flex items-center justify-center gap-1.5 cursor-pointer border ${
                sessionMode === "sprint"
                  ? "bg-blue-600 text-white border-blue-400 shadow-[0_0_12px_rgba(59,130,246,0.3)]"
                  : "bg-blue-950/30 text-blue-300 border-blue-500/30 hover:bg-blue-900/40"
              }`}
            >
              <Flag className="w-3.5 h-3.5" />
              <span>SPRINT RACE</span>
            </button>
          </div>

          <div className="flex gap-2">
            <a
              href="/qualifying"
              target="_blank"
              rel="noreferrer"
              className="flex-1 py-1.5 px-2 rounded-lg text-[10px] font-orbitron font-semibold text-zinc-300 hover:text-white bg-zinc-800/80 hover:bg-zinc-700/80 border border-zinc-700/80 flex items-center justify-center gap-1.5 transition-colors"
            >
              <ExternalLink className="w-3 h-3 text-purple-400" />
              <span>OPEN /qualifying</span>
            </a>
            <a
              href="/scoreboard"
              target="_blank"
              rel="noreferrer"
              className="flex-1 py-1.5 px-2 rounded-lg text-[10px] font-orbitron font-semibold text-zinc-300 hover:text-white bg-zinc-800/80 hover:bg-zinc-700/80 border border-zinc-700/80 flex items-center justify-center gap-1.5 transition-colors"
            >
              <ExternalLink className="w-3 h-3 text-blue-400" />
              <span>OPEN /scoreboard</span>
            </a>
          </div>
        </div>
      </div>

      {/* Race Controls */}
      <div>
        <div className="text-[11px] font-orbitron font-semibold text-zinc-400 tracking-wider mb-2">
          RACE CONTROLS
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <button
            data-testid="btn-set-grid"
            onClick={handleSetGrid}
            className="py-3 px-3 rounded-xl text-xs font-bold font-orbitron tracking-wider bg-blue-600/20 text-blue-400 border border-blue-500/40 hover:bg-blue-600/30 transition-all flex items-center justify-center gap-2"
          >
            <MapPin className="w-4 h-4" />
            <span>SET GRID</span>
          </button>

          <button
            data-testid="btn-restart-session"
            onClick={handleRestartRace}
            className="py-3 px-3 rounded-xl text-xs font-bold font-orbitron tracking-wider bg-cyan-600/20 text-cyan-400 border border-cyan-500/40 hover:bg-cyan-600/30 transition-all flex items-center justify-center gap-2"
          >
            <RotateCcw className="w-4 h-4" />
            <span>RESTART</span>
          </button>
        </div>

        <button
          data-testid="btn-reset-penalties"
          onClick={handleResetPenalties}
          className="w-full mt-2.5 py-3 px-4 rounded-xl text-xs font-bold font-orbitron tracking-wider bg-purple-600/20 text-purple-300 border border-purple-500/40 hover:bg-purple-600/30 transition-all flex items-center justify-center gap-2"
        >
          <Brush className="w-4 h-4" />
          <span>RESET ALL PENALTIES</span>
        </button>
      </div>

      {/* Broadcast Director Shortcut */}
      <div>
        <button
          data-testid="btn-open-dedicated-broadcast"
          onClick={() => {
            setActivePanel(null);
            setCurrentRoute("director");
            if (typeof window !== "undefined") {
              window.history.pushState(null, "", "/director");
            }
          }}
          className="w-full py-2.5 px-3 rounded-xl text-xs font-bold font-orbitron tracking-wider bg-purple-500/20 hover:bg-purple-500/30 text-purple-300 hover:text-white border border-purple-500/40 flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <Tv className="w-4 h-4 text-purple-400" />
          <span>OPEN DIRECTOR STUDIO (/director)</span>
        </button>
      </div>
    </div>
  );
};

