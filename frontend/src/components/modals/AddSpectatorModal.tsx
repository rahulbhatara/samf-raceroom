import React, { useEffect, useRef, useState } from "react";
import { X, Dices, Ticket, Copy, Check } from "lucide-react";
import { useRaceStore } from "../../stores/raceStore";
import { api } from "../../services/api";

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
        addToast(`Spectator ticket generated: ${generated}`, "success");
        const updated = await api.getSpectators();
        setSpectators(updated);
      } else {
        addToast(res.status || "Failed to generate ticket", "error");
      }
    } catch (err: any) {
      addToast(err.message || "Failed to generate ticket", "error");
    } finally {
      setIsLoading(false);
    }
  };

  const handleCopyTicket = (tokenText: string) => {
    navigator.clipboard
      .writeText(tokenText)
      .then(() => {
        setHasCopied(true);
        addToast(`Token "${tokenText}" copied to clipboard`, "success");
        if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
        copyTimerRef.current = setTimeout(() => {
          copyTimerRef.current = null;
          setHasCopied(false);
        }, 2000);
      })
      .catch(() => {
        addToast("Failed to copy token to clipboard", "error");
      });
  };

  return (
    <div
      data-testid="add-spectator-modal"
      className="fixed inset-0 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in duration-150"
    >
      <div className="w-full max-w-md bg-zinc-950 border border-zinc-800 rounded-2xl shadow-2xl p-6 relative">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-zinc-800/80 mb-5">
          <div className="flex items-center gap-2">
            <Ticket className="w-4 h-4 text-amber-400" />
            <h2 className="font-orbitron font-bold text-sm text-zinc-100 tracking-wider">
              GENERATE SPECTATOR TICKET
            </h2>
          </div>
          <button
            onClick={handleClose}
            className="p-1 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {createdToken ? (
          <div className="flex flex-col gap-4">
            <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-center">
              <div className="text-xs text-emerald-400 font-semibold mb-1">
                ✓ Ticket Generated Successfully!
              </div>
              <div className="text-lg font-mono font-black text-white tracking-widest my-2 select-all">
                {createdToken}
              </div>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                data-testid="btn-copy-generated-token"
                onClick={() => handleCopyTicket(createdToken)}
                className="flex-1 py-2.5 px-4 rounded-xl text-xs font-bold font-mono bg-zinc-800 hover:bg-zinc-700 text-amber-300 border border-zinc-700 flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {hasCopied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                <span>{hasCopied ? "COPIED!" : "COPY TOKEN"}</span>
              </button>

              <button
                type="button"
                onClick={handleClose}
                className="py-2.5 px-4 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-400 text-black font-orbitron transition-colors cursor-pointer"
              >
                DONE
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-mono text-zinc-400">
                  CUSTOM TOKEN (OPTIONAL)
                </label>
                <span className="text-[10px] text-zinc-500">Kosongkan untuk random auto-token</span>
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  data-testid="input-spectator-token"
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  placeholder="SAMC-XXXXXX (atau custom code)"
                  className="flex-1 px-3.5 py-2.5 rounded-xl bg-zinc-900/90 border border-zinc-800 text-xs font-mono text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-amber-500 transition-colors"
                />
                <button
                  type="button"
                  data-testid="btn-generate-token"
                  onClick={handleRandomToken}
                  className="px-3.5 py-2.5 rounded-xl bg-zinc-800 text-amber-400 hover:bg-zinc-700 border border-zinc-700 text-xs font-bold font-mono flex items-center gap-1.5 transition-colors cursor-pointer"
                  title="Generate Random Token"
                >
                  <Dices className="w-4 h-4" />
                  <span>RANDOM</span>
                </button>
              </div>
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
                data-testid="btn-submit-spectator"
                className="px-5 py-2 text-xs font-bold font-orbitron rounded-xl bg-amber-500 text-black hover:bg-amber-400 active:scale-[0.98] transition-all shadow-md disabled:opacity-50 cursor-pointer flex items-center gap-1.5"
              >
                <Ticket className="w-3.5 h-3.5" />
                <span>{isLoading ? "GENERATING..." : "GENERATE TICKET"}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
