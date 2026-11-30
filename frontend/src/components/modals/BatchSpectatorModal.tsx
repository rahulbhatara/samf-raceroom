import React, { useEffect, useRef, useState } from "react";
import { X, Sparkles, Copy, Check, Ticket } from "lucide-react";
import { useRaceStore } from "../../stores/raceStore";
import { api } from "../../services/api";

export const BatchSpectatorModal: React.FC = () => {
  const activeModal = useRaceStore((s) => s.activeModal);
  const setActiveModal = useRaceStore((s) => s.setActiveModal);
  const setSpectators = useRaceStore((s) => s.setSpectators);
  const addToast = useRaceStore((s) => s.addToast);

  const [count, setCount] = useState<number>(5);
  const [createdTickets, setCreatedTickets] = useState<Array<{ id: number; token: string; color: string }>>([]);
  const [hasCopied, setHasCopied] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  if (activeModal !== "batchSpectator") return null;

  const handleClose = () => {
    if (copyTimerRef.current) {
      clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }
    setCount(5);
    setCreatedTickets([]);
    setHasCopied(false);
    setIsLoading(false);
    setActiveModal(null);
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

    try {
      const ticketCount = Math.max(1, Math.min(count, 50));
      const res = await api.batchAddSpectators(ticketCount);

      if (res.success && res.tickets) {
        setCreatedTickets(res.tickets);
        addToast(`Generated ${res.tickets.length} spectator tickets`, "success");
        const fresh = await api.getSpectators();
        setSpectators(fresh);
      } else {
        addToast(res.status || "Failed to batch generate tickets", "error");
      }
    } catch (err: any) {
      addToast(err.message || "Batch generation failed", "error");
    } finally {
      setIsLoading(false);
    }
  };

  const handleCopyAll = () => {
    if (createdTickets.length === 0) return;
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const lines = createdTickets.map(
      (t, idx) => `Ticket #${idx + 1}: ${t.token} -> ${origin}/scoreboard?token=${encodeURIComponent(t.token)}`
    );
    navigator.clipboard
      .writeText(lines.join("\n"))
      .then(() => {
        setHasCopied(true);
        addToast(`Copied ${createdTickets.length} tickets to clipboard`, "success");
        if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
        copyTimerRef.current = setTimeout(() => {
          copyTimerRef.current = null;
          setHasCopied(false);
        }, 2500);
      })
      .catch(() => {
        addToast("Failed to copy tickets to clipboard", "error");
      });
  };

  return (
    <div
      data-testid="batch-spectator-modal"
      className="fixed inset-0 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in duration-150"
    >
      <div className="w-full max-w-md bg-zinc-950 border border-zinc-800 rounded-2xl shadow-2xl p-6 relative max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-zinc-800/80 mb-5 shrink-0">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-400" />
            <h2 className="font-orbitron font-bold text-sm text-zinc-100 tracking-wider">
              BATCH GENERATE TICKETS
            </h2>
          </div>
          <button
            onClick={handleClose}
            className="p-1 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {createdTickets.length > 0 ? (
          <div className="flex-1 flex flex-col min-h-0 gap-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-emerald-400">
                ✓ {createdTickets.length} Tickets Generated
              </span>
              <button
                type="button"
                data-testid="btn-copy-all-tickets"
                onClick={handleCopyAll}
                className="px-3 py-1.5 rounded-lg text-xs font-mono font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40 hover:bg-amber-500/30 flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                {hasCopied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{hasCopied ? "COPIED ALL!" : "COPY ALL TICKETS"}</span>
              </button>
            </div>

            {/* Generated list */}
            <div className="flex-1 overflow-y-auto pr-1 flex flex-col gap-2 max-h-64">
              {createdTickets.map((t, idx) => (
                <div
                  key={t.id || idx}
                  className="p-2.5 rounded-xl bg-zinc-900/80 border border-zinc-800 flex items-center justify-between"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-zinc-500 text-xs font-mono">#{idx + 1}</span>
                    <span className="font-mono text-xs font-bold text-zinc-100 tracking-wider">
                      {t.token}
                    </span>
                  </div>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-zinc-800 text-zinc-400">
                    Unclaimed
                  </span>
                </div>
              ))}
            </div>

            <div className="flex justify-end pt-2 border-t border-zinc-800/80 shrink-0">
              <button
                type="button"
                onClick={handleClose}
                className="px-5 py-2 text-xs font-bold bg-amber-500 hover:bg-amber-400 text-black font-orbitron rounded-xl transition-colors cursor-pointer"
              >
                DONE
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleGenerate} className="flex flex-col gap-4">
            <div>
              <label className="block text-xs font-mono text-zinc-400 mb-1.5">
                NUMBER OF TICKETS TO GENERATE
              </label>
              <div className="flex gap-2 mb-2">
                {[1, 3, 5, 10, 20].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setCount(preset)}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-mono font-semibold transition-colors cursor-pointer border ${
                      count === preset
                        ? "bg-amber-500 text-black border-amber-400"
                        : "bg-zinc-900 text-zinc-300 border-zinc-800 hover:border-zinc-700"
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <input
                type="number"
                data-testid="input-batch-count"
                min={1}
                max={50}
                value={count}
                onChange={(e) => setCount(Math.max(1, parseInt(e.target.value, 10) || 1))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-900/90 border border-zinc-800 text-xs font-mono text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-amber-500 transition-colors"
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-zinc-800/80 mt-2">
              <button
                type="button"
                onClick={handleClose}
                className="px-4 py-2 text-xs font-medium rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-zinc-200 transition-colors cursor-pointer"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={isLoading}
                data-testid="btn-submit-batch-spectator"
                className="px-5 py-2 text-xs font-bold font-orbitron rounded-xl bg-amber-500 text-black hover:bg-amber-400 active:scale-[0.98] transition-all shadow-md disabled:opacity-50 cursor-pointer flex items-center gap-1.5"
              >
                <Ticket className="w-3.5 h-3.5" />
                <span>{isLoading ? "GENERATING..." : `GENERATE ${count} TICKETS`}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
