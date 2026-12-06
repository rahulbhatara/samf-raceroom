import React, { useRef, useEffect } from "react";
import { ScrollText, Trash2 } from "lucide-react";
import { useRaceStore } from "../../stores/raceStore";
import { api } from "../../services/api";
import { ActionButton, EmptyState } from "../ui/Primitives";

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
      addToast("Log aktivitas berhasil dibersihkan", "info");
    } catch {
      addToast("Gagal membersihkan log aktivitas", "error");
    }
  };

  const getEntryColor = (entry: string) => {
    const upper = entry.toUpperCase();
    if (upper.includes("YELLOW") || upper.includes("COLLISION")) return "text-amber-400";
    if (upper.includes("BLUE FLAG")) return "text-sky-400";
    if (upper.includes("RED") || upper.includes("BLACK")) return "text-red-400";
    if (upper.includes("GREEN") || upper.includes("ADDED") || upper.includes("SET"))
      return "text-emerald-400";
    if (upper.includes("PENALTY")) return "text-orange-400";
    if (upper.includes("PIT")) return "text-purple-400";
    return "text-slate-300";
  };

  return (
    <div data-testid="panel-log" className="flex flex-col h-full gap-3 select-none">
      <div className="flex items-center justify-between text-[11px] text-slate-400">
        <span>Catatan Aktivitas Kendali Balap</span>
        <span className="font-mono tabular-nums text-slate-300">{logEntries.length} baris</span>
      </div>

      <div
        ref={scrollRef}
        data-testid="log-container"
        className="flex-1 overflow-y-auto font-mono text-[11px] p-3 rounded-xl bg-[#0A0D12] border border-[#1E2736] flex flex-col gap-1.5"
      >
        {logEntries.length === 0 ? (
          <div className="my-auto py-4">
            <EmptyState
              compact
              icon={<ScrollText className="w-5 h-5" />}
              title="Belum ada catatan log"
              description="Setiap perubahan bendera, penalti, dan aksi sesi akan tercatat otomatis di sini."
            />
          </div>
        ) : (
          logEntries.map((entry, idx) => (
            <div
              key={idx}
              data-testid={`log-entry-${idx}`}
              className={`py-1 border-b border-[#1E2736]/70 last:border-b-0 leading-relaxed break-words tabular-nums ${getEntryColor(
                entry
              )}`}
            >
              {entry}
            </div>
          ))
        )}
      </div>

      <ActionButton
        variant="danger"
        size="md"
        fullWidth
        data-testid="btn-clear-log"
        onClick={handleClearLog}
      >
        <Trash2 className="w-3.5 h-3.5" />
        <span>Bersihkan Log</span>
      </ActionButton>
    </div>
  );
};
