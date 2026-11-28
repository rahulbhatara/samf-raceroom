import React, { useRef, useEffect } from "react";
import { Trash2 } from "lucide-react";
import { useRaceStore } from "../../stores/raceStore";
import { api } from "../../services/api";

export const EventLogPanel: React.FC = () => {
  const logEntries = useRaceStore((s) => s.logEntries);
  const clearLogEntries = useRaceStore((s) => s.clearLogEntries);
  const addToast = useRaceStore((s) => s.addToast);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [logEntries]);

  const handleClearLog = async () => {
    try {
      await api.clearLog();
      clearLogEntries();
      addToast("Log cleared", "info");
    } catch {
      addToast("Failed to clear log", "error");
    }
  };

  const getEntryColor = (entry: string) => {
    const upper = entry.toUpperCase();
    if (upper.includes("YELLOW") || upper.includes("COLLISION")) return "text-amber-400";
    if (upper.includes("BLUE FLAG")) return "text-blue-400";
    if (upper.includes("RED") || upper.includes("BLACK")) return "text-red-400";
    if (upper.includes("GREEN") || upper.includes("ADDED") || upper.includes("SET"))
      return "text-emerald-400";
    if (upper.includes("PENALTY")) return "text-orange-400";
    if (upper.includes("PIT")) return "text-purple-400";
    return "text-zinc-300";
  };

  return (
    <div data-testid="panel-log" className="flex flex-col h-full gap-3 select-none">
      {/* Log Feed */}
      <div
        ref={scrollRef}
        data-testid="log-container"
        className="flex-1 overflow-y-auto font-mono text-[11px] p-3 rounded-xl bg-zinc-950/80 border border-zinc-800/80 flex flex-col gap-1.5"
      >
        {logEntries.length === 0 ? (
          <div className="text-center py-12 text-zinc-600 font-sans text-xs italic">
            No log entries yet
          </div>
        ) : (
          logEntries.map((entry, idx) => (
            <div
              key={idx}
              data-testid={`log-entry-${idx}`}
              className={`py-1 border-b border-zinc-900/60 leading-relaxed break-words ${getEntryColor(
                entry
              )}`}
            >
              {entry}
            </div>
          ))
        )}
      </div>

      {/* Clear Log Button */}
      <button
        data-testid="btn-clear-log"
        onClick={handleClearLog}
        className="w-full py-2.5 px-4 rounded-xl text-xs font-semibold bg-red-500/10 border border-red-500/30 text-red-400 hover:bg-red-500/20 transition-all flex items-center justify-center gap-2"
      >
        <Trash2 className="w-4 h-4" />
        <span>🗑️ Clear Display</span>
      </button>
    </div>
  );
};

