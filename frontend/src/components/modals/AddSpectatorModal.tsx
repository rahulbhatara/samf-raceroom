import React, { useEffect, useRef, useState } from "react";
import { Dices, Ticket, Copy, Check, CheckCircle2 } from "lucide-react";
import { useRaceStore } from "../../stores/raceStore";
import { api } from "../../services/api";
import { ActionButton, INPUT_CLASS, LABEL_CLASS, ModalShell } from "../ui/Primitives";

export const AddSpectatorModal: React.FC = () => {
  const activeModal = useRaceStore((s) => s.activeModal);
  const setActiveModal = useRaceStore((s) => s.setActiveModal);
  const setSpectators = useRaceStore((s) => s.setSpectators);
  const addToast = useRaceStore((s) => s.addToast);

  const [token, setToken] = useState<string>("");
  const [createdToken, setCreatedToken] = useState<string | null>(null);
  const [hasCopied, setHasCopied] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  if (activeModal !== "addSpectator") return null;

  const handleClose = () => {
    if (copyTimerRef.current) {
      clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }
    setToken("");
    setCreatedToken(null);
    setHasCopied(false);
    setIsLoading(false);
    setActiveModal(null);
  };

  const handleRandomToken = () => {
    const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
    let rand = "SAMC-";
    for (let i = 0; i < 6; i++) {
      rand += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setToken(rand);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

    try {
      const res = await api.generateTicket(token.trim());
      if (res.success) {
        const generated = res.ticket?.token || token.trim() || "SAMC-TICKET";
        setCreatedToken(generated);
        addToast(`Tiket penonton berhasil dibuat: ${generated}`, "success");
        const updated = await api.getSpectators();
        setSpectators(updated);
      } else {
        addToast(res.status || "Gagal membuat tiket penonton", "error");
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Gagal membuat tiket penonton";
      addToast(msg, "error");
    } finally {
      setIsLoading(false);
    }
  };

  const handleCopyTicket = (tokenText: string) => {
    navigator.clipboard
      .writeText(tokenText)
      .then(() => {
        setHasCopied(true);
        addToast(`Token "${tokenText}" disalin ke clipboard`, "success");
        if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
        copyTimerRef.current = setTimeout(() => {
          copyTimerRef.current = null;
          setHasCopied(false);
        }, 2000);
      })
      .catch(() => {
        addToast("Gagal menyalin token ke clipboard", "error");
      });
  };

  return (
    <ModalShell
      testId="add-spectator-modal"
      title="Buat Tiket Penonton"
      icon={<Ticket className="w-4 h-4" />}
      onClose={handleClose}
    >
      {createdToken ? (
        <div className="flex flex-col gap-4">
          <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-center">
            <div className="inline-flex items-center gap-1.5 text-xs text-emerald-400 font-semibold mb-1.5">
              <CheckCircle2 className="w-4 h-4" />
              <span>Tiket Berhasil Dibuat</span>
            </div>
            <div className="text-lg font-mono font-bold text-white tracking-widest my-1 select-all tabular-nums">
              {createdToken}
            </div>
          </div>

          <div className="flex gap-2">
            <ActionButton
              variant="secondary"
              size="md"
              fullWidth
              data-testid="btn-copy-generated-token"
              onClick={() => handleCopyTicket(createdToken)}
              className="flex-1"
            >
              {hasCopied ? (
                <Check className="w-4 h-4 text-emerald-400" />
              ) : (
                <Copy className="w-4 h-4 text-amber-400" />
              )}
              <span>{hasCopied ? "Tersalin" : "Salin Token"}</span>
            </ActionButton>

            <ActionButton variant="primary" size="md" onClick={handleClose}>
              Selesai
            </ActionButton>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="spectator-token" className={`${LABEL_CLASS} mb-0`}>
                Kode Token Kustom (Opsional)
              </label>
              <span className="text-[10px] text-slate-500">Kosongkan untuk kode acak</span>
            </div>

            <div className="flex gap-2">
              <input
                id="spectator-token"
                type="text"
                data-testid="input-spectator-token"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="SAMC-XXXXXX"
                className={`${INPUT_CLASS} font-mono`}
              />
              <ActionButton
                variant="secondary"
                size="md"
                data-testid="btn-generate-token"
                onClick={handleRandomToken}
                title="Buat kode acak"
              >
                <Dices className="w-3.5 h-3.5 text-amber-400" />
                <span>Acak</span>
              </ActionButton>
            </div>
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
              data-testid="btn-submit-spectator"
            >
              <Ticket className="w-3.5 h-3.5" />
              <span>{isLoading ? "Membuat..." : "Buat Tiket"}</span>
            </ActionButton>
          </div>
        </form>
      )}
    </ModalShell>
  );
};
