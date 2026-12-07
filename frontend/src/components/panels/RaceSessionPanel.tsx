import React, { useRef } from "react";
import { Upload, MapPin, RotateCcw, Eraser, Timer, Flag, ExternalLink, Tv, CheckCircle2 } from "lucide-react";
import { useRaceStore } from "../../stores/raceStore";
import { api } from "../../services/api";
import { requestConfirmation } from "../../utils/dialog";
import { ActionButton } from "../ui/Primitives";

const MODE_LABELS: Record<string, string> = {
  sprint: "Sprint",
  qualifying: "Qualifying",
  endurance: "WEC",
};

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
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "Failed to read track file";
        addToast(msg, "error");
      }
    };
    reader.readAsText(file);
  };

  const handleSetGrid = async () => {
    try {
      await api.setGrid();
      addToast("Starting grid saved", "success");
    } catch {
      addToast("Failed to save grid", "error");
    }
  };

  const handleRestartRace = () => {
    requestConfirmation({
      title: "Restart Session?",
      message: "Reset lap records and positions while keeping the current driver grid.",
      confirmText: "Restart",
      cancelText: "Cancel",
      variant: "warning",
      onConfirm: async () => {
        try {
          await api.restartRace();
          addToast("Session restarted", "success");
        } catch {
          addToast("Failed to restart session", "error");
        }
      },
    });
  };

  const handleResetPenalties = () => {
    requestConfirmation({
      title: "Clear Penalties?",
      message: "Remove all active time penalties across every car.",
      confirmText: "Clear All",
      cancelText: "Cancel",
      variant: "danger",
      onConfirm: async () => {
        try {
          await api.resetPenalties();
          addToast("All penalties cleared", "success");
        } catch {
          addToast("Failed to clear penalties", "error");
        }
      },
    });
  };

  return (
    <div data-testid="panel-race" className="flex flex-col gap-4 h-full overflow-y-auto pr-0.5 select-none">
      {/* Track Definition Upload */}
      <section className="flex flex-col gap-1.5">
        <div className="text-[11px] font-medium text-slate-400">Track Definition</div>
        <div className="p-3 bg-[#11151C] rounded-md border border-[#1E2430] flex flex-col gap-2">
          <input
            type="file"
            ref={fileInputRef}
            data-testid="trackdef-upload"
            accept=".trackdef.json,.json"
            onChange={handleFileUpload}
            className="hidden"
          />

          <button
            type="button"
            data-testid="btn-upload-trackdef"
            onClick={() => fileInputRef.current?.click()}
            className="w-full py-2 px-3 rounded-md border border-dashed border-[#3A455A] hover:border-amber-500/60 text-xs font-medium text-slate-200 hover:text-white flex items-center justify-center gap-2 transition-colors bg-[#171C26] cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5 text-amber-400" strokeWidth={1.75} />
            <span>Upload .trackdef.json</span>
          </button>

          <div data-testid="loaded-track-name" className="text-[11px] font-mono text-center">
            {trackName ? (
              <span className="inline-flex items-center gap-1.5 text-emerald-400 font-semibold">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                <span>{trackName}</span>
              </span>
            ) : (
              <span className="text-slate-500">No track loaded</span>
            )}
          </div>
        </div>
      </section>

      {/* Session Mode */}
      <section className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-medium text-slate-400">Session Mode</span>
          <span className="font-mono text-amber-400 font-semibold">
            {MODE_LABELS[sessionMode] || sessionMode}
          </span>
        </div>

        <div className="p-3 bg-[#11151C] rounded-md border border-[#1E2430] flex flex-col gap-2">
          <div className="grid grid-cols-2 gap-1.5">
            <ActionButton
              data-testid="btn-mode-qualifying"
              variant={sessionMode === "qualifying" ? "primary" : "secondary"}
              size="md"
              onClick={async () => {
                try {
                  await api.setSessionMode("qualifying");
                  addToast("Qualifying mode active", "success");
                } catch {
                  addToast("Failed to switch mode", "error");
                }
              }}
            >
              <Timer className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>Qualifying</span>
            </ActionButton>

            <ActionButton
              data-testid="btn-mode-sprint"
              variant={sessionMode === "sprint" ? "primary" : "secondary"}
              size="md"
              onClick={async () => {
                try {
                  await api.setSessionMode("sprint");
                  addToast("Sprint mode active", "success");
                } catch {
                  addToast("Failed to switch mode", "error");
                }
              }}
            >
              <Flag className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>Sprint</span>
            </ActionButton>
          </div>

          <div className="grid grid-cols-2 gap-1.5 pt-2 border-t border-[#1E2430]">
            <a
              href="/qualifying"
              target="_blank"
              rel="noreferrer"
              className="h-7 px-2 rounded-md text-[11px] font-mono text-slate-300 hover:text-white bg-[#171C26] hover:bg-[#1E2533] border border-[#2A3242] inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <ExternalLink className="w-3 h-3 text-slate-400" strokeWidth={1.75} />
              <span>/qualifying</span>
            </a>
            <a
              href="/scoreboard"
              target="_blank"
              rel="noreferrer"
              className="h-7 px-2 rounded-md text-[11px] font-mono text-slate-300 hover:text-white bg-[#171C26] hover:bg-[#1E2533] border border-[#2A3242] inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <ExternalLink className="w-3 h-3 text-slate-400" strokeWidth={1.75} />
              <span>/scoreboard</span>
            </a>
          </div>
        </div>
      </section>

      {/* Race Controls */}
      <section className="flex flex-col gap-1.5">
        <div className="text-[11px] font-medium text-slate-400">Session Controls</div>
        <div className="grid grid-cols-2 gap-1.5">
          <ActionButton data-testid="btn-set-grid" variant="secondary" size="md" onClick={handleSetGrid}>
            <MapPin className="w-3.5 h-3.5 text-amber-400" strokeWidth={1.75} />
            <span>Set Grid</span>
          </ActionButton>

          <ActionButton
            data-testid="btn-restart-session"
            variant="secondary"
            size="md"
            onClick={handleRestartRace}
          >
            <RotateCcw className="w-3.5 h-3.5 text-amber-400" strokeWidth={1.75} />
            <span>Restart</span>
          </ActionButton>
        </div>

        <ActionButton
          data-testid="btn-reset-penalties"
          variant="danger"
          size="md"
          fullWidth
          onClick={handleResetPenalties}
        >
          <Eraser className="w-3.5 h-3.5" strokeWidth={1.75} />
          <span>Clear Penalties</span>
        </ActionButton>
      </section>

      {/* Broadcast Director Shortcut */}
      <section className="pt-2 border-t border-[#1E2430]">
        <ActionButton
          data-testid="btn-open-dedicated-broadcast"
          variant="secondary"
          size="md"
          fullWidth
          onClick={() => {
            setActivePanel(null);
            setCurrentRoute("director");
            if (typeof window !== "undefined") {
              window.history.pushState(null, "", "/director");
            }
          }}
        >
          <Tv className="w-3.5 h-3.5 text-amber-400" strokeWidth={1.75} />
          <span>Broadcast (/director)</span>
        </ActionButton>
      </section>
    </div>
  );
};
