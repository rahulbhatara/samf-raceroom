import React, { useEffect, useRef, useState } from "react";
import { Sparkles, Copy, Check, Ticket, CheckCircle2 } from "lucide-react";
import { useRaceStore } from "../../stores/raceStore";
import { api } from "../../services/api";
import { ActionButton, INPUT_CLASS, LABEL_CLASS, ModalShell } from "../ui/Primitives";

export const BatchSpectatorModal: React.FC = () => {
  const activeModal = useRaceStore((s) => s.activeModal);
  const setActiveModal = useRaceStore((s) => s.setActiveModal);
  const setSpectators = useRaceStore((s) => s.setSpectators);
  const addToast = useRaceStore((s) => s.addToast);

  const [count, setCount] = useState<number>(5);
  const [createdTickets, setCreatedTickets] = useState<
    Array<{ id: number; token: string; color: string }>
  >([]);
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
        addToast(`${res.tickets.length} tiket penonton berhasil dibuat`, "success");
        const fresh = await api.getSpectators();
        setSpectators(fresh);
      } else {
        addToast(res.status || "Gagal membuat tiket massal", "error");
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Pembuatan tiket massal gagal";
      addToast(msg, "error");
    } finally {
      setIsLoading(false);
    }
  };

  const handleCopyAll = () => {
    if (createdTickets.length === 0) return;
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const lines = createdTickets.map(
      (t, idx) =>
        `Tiket #${idx + 1}: ${t.token} -> ${origin}/scoreboard?token=${encodeURIComponent(t.token)}`
    );
    navigator.clipboard
      .writeText(lines.join("\n"))
      .then(() => {
        setHasCopied(true);
        addToast(`${createdTickets.length} tiket disalin ke clipboard`, "success");
        if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
        copyTimerRef.current = setTimeout(() => {
          copyTimerRef.current = null;
          setHasCopied(false);
        }, 2500);
      })
      .catch(() => {
        addToast("Gagal menyalin daftar tiket ke clipboard", "error");
      });
  };

  return (
    <ModalShell
      testId="batch-spectator-modal"
      title="Buat Tiket Massal"
      icon={<Sparkles className="w-4 h-4" />}
      onClose={handleClose}
    >
      {createdTickets.length > 0 ? (
        <div className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400 tabular-nums">
              <CheckCircle2 className="w-4 h-4" />
              <span>{createdTickets.length} Tiket Dibuat</span>
            </span>

            <ActionButton
              variant="secondary"
              size="sm"
              data-testid="btn-copy-all-tickets"
              onClick={handleCopyAll}
            >
              {hasCopied ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-amber-400" />
              )}
              <span>{hasCopied ? "Semua Tersalin" : "Salin Semua"}</span>
            </ActionButton>
          </div>

          <div className="overflow-y-auto pr-1 flex flex-col gap-1.5 max-h-64">
            {createdTickets.map((t, idx) => (
              <div
                key={t.id || idx}
                className="px-3 py-2 rounded-lg bg-[#0E131B] border border-[#1E2736] flex items-center justify-between"
              >
                <div className="flex items-center gap-2">
                  <span className="text-slate-500 text-[11px] font-mono tabular-nums">
                    #{idx + 1}
                  </span>
                  <span className="font-mono text-xs font-bold text-slate-100 tracking-wider tabular-nums">
                    {t.token}
                  </span>
                </div>
                <span className="text-[10px] font-medium text-slate-400">Belum diklaim</span>
              </div>
            ))}
          </div>

          <div className="flex justify-end pt-3 border-t border-[#1E2736]">
            <ActionButton variant="primary" size="md" onClick={handleClose}>
              Selesai
            </ActionButton>
          </div>
        </div>
      ) : (
        <form onSubmit={handleGenerate} className="flex flex-col gap-4">
          <div>
            <label htmlFor="batch-ticket-count" className={LABEL_CLASS}>
              Jumlah Tiket (1–50)
            </label>
            <div className="grid grid-cols-5 gap-1.5 mb-2.5">
              {[1, 3, 5, 10, 20].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setCount(preset)}
                  className={`py-1.5 rounded-lg text-xs font-mono font-semibold tabular-nums transition-colors cursor-pointer border ${
                    count === preset
                      ? "bg-amber-500 text-[#0A0D12] border-amber-400"
                      : "bg-[#161D29] text-slate-300 border-[#273244] hover:border-[#384760]"
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
            <input
              id="batch-ticket-count"
              type="number"
              data-testid="input-batch-count"
              min={1}
              max={50}
              value={count}
              onChange={(e) => setCount(Math.max(1, parseInt(e.target.value, 10) || 1))}
              className={`${INPUT_CLASS} font-mono tabular-nums`}
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#1E2736]">
            <ActionButton variant="secondary" size="md" onClick={handleClose}>
              Batal
            </ActionButton>

            <ActionButton
              type="submit"
              variant="primary"
              size="md"
              disabled={isLoading}
              data-testid="btn-submit-batch-spectator"
            >
              <Ticket className="w-3.5 h-3.5" />
              <span>{isLoading ? "Membuat..." : `Buat ${count} Tiket`}</span>
            </ActionButton>
          </div>
        </form>
      )}
    </ModalShell>
  );
};
