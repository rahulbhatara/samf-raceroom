import React, { useEffect, useRef, useState } from "react";
import { Dices, Ticket, Copy, Check, CheckCircle2 } from "lucide-react";
import { useRaceStore } from "../../stores/raceStore";
import { api } from "../../services/api";
import { ActionButton, IconButton, INPUT_CLASS, LABEL_CLASS, ModalShell } from "../ui/Primitives";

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
        addToast(`Ticket created: ${generated}`, "success");
        const updated = await api.getSpectators();
        setSpectators(updated);
      } else {
        addToast(res.status || "Failed to create ticket", "error");
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to create ticket";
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
        addToast(`Copied "${tokenText}"`, "success");
        if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
        copyTimerRef.current = setTimeout(() => {
          copyTimerRef.current = null;
          setHasCopied(false);
        }, 2000);
      })
      .catch(() => {
        addToast("Clipboard copy failed", "error");
      });
  };

  return (
    <ModalShell
      testId="add-spectator-modal"
      title="New Ticket"
      icon={<Ticket className="w-4 h-4" strokeWidth={1.75} />}
      onClose={handleClose}
    >
      {createdToken ? (
        <div className="flex flex-col gap-3.5">
          <div className="p-3.5 rounded-md bg-emerald-500/10 border border-emerald-500/30 text-center">
            <div className="inline-flex items-center gap-1.5 text-xs text-emerald-400 font-semibold mb-1">
              <CheckCircle2 className="w-4 h-4" strokeWidth={1.75} />
              <span>Ticket Created</span>
            </div>
            <div className="text-lg font-mono font-bold text-white tracking-widest my-0.5 select-all tabular-nums">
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
                <Check className="w-4 h-4 text-emerald-400" strokeWidth={1.75} />
              ) : (
                <Copy className="w-4 h-4 text-amber-400" strokeWidth={1.75} />
              )}
              <span>{hasCopied ? "Copied" : "Copy"}</span>
            </ActionButton>

            <ActionButton variant="primary" size="md" onClick={handleClose}>
              Done
            </ActionButton>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
          <div>
            <label htmlFor="spectator-token" className={LABEL_CLASS}>
              Token (Optional)
            </label>

            <div className="flex gap-1.5">
              <input
                id="spectator-token"
                type="text"
                data-testid="input-spectator-token"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="SAMC-XXXXXX"
                className={`${INPUT_CLASS} font-mono`}
              />
              <IconButton
                size="md"
                variant="default"
                label="Random token"
                data-testid="btn-generate-token"
                onClick={handleRandomToken}
                className="text-amber-400 hover:text-amber-300"
              >
                <Dices className="w-4 h-4" strokeWidth={1.75} />
              </IconButton>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#1E2430]">
            <ActionButton variant="secondary" size="md" onClick={handleClose}>
              Cancel
            </ActionButton>

            <ActionButton
              type="submit"
              variant="primary"
              size="md"
              disabled={isLoading}
              data-testid="btn-submit-spectator"
            >
              <Ticket className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>{isLoading ? "Creating..." : "Create"}</span>
            </ActionButton>
          </div>
        </form>
      )}
    </ModalShell>
  );
};
