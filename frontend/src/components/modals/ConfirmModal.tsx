import React, { useState } from "react";
import { AlertTriangle, Flag, X } from "lucide-react";
import { useRaceStore } from "../../stores/raceStore";
import { api } from "../../services/api";

export const ConfirmModal: React.FC = () => {
  const activeModal = useRaceStore((s) => s.activeModal);
  const setActiveModal = useRaceStore((s) => s.setActiveModal);
  const confirmConfig = useRaceStore((s) => s.confirmConfig);
  const closeConfirm = useRaceStore((s) => s.closeConfirm);
  const setSelectedDriverNumber = useRaceStore((s) => s.setSelectedDriverNumber);
  const addToast = useRaceStore((s) => s.addToast);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isEndRace = activeModal === "confirmEnd";
  const isResetRace = activeModal === "confirmReset";

  if (!confirmConfig && !isEndRace && !isResetRace) return null;

  const handleClose = () => {
    if (confirmConfig) {
      closeConfirm();
    } else {
      setActiveModal(null);
    }
  };

  const handleConfirm = async () => {
    setIsSubmitting(true);
    try {
      if (confirmConfig?.onConfirm) {
        await confirmConfig.onConfirm();
        closeConfirm();
      } else if (isEndRace) {
        await api.endRace();
        addToast("CHECKERED FLAG - Race Ended", "success");
        setActiveModal(null);
      } else if (isResetRace) {
        await api.resetRace();
        setSelectedDriverNumber(null);
        addToast("Race reset complete", "info");
        setActiveModal(null);
      }
    } catch {
      if (confirmConfig) {
        addToast("Action failed", "error");
      } else {
        addToast(`Failed to ${isEndRace ? "end" : "reset"} race`, "error");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const title = confirmConfig
    ? confirmConfig.title
    : isEndRace
    ? "END RACE?"
    : "RESET RACE?";

  const message = confirmConfig
    ? confirmConfig.message
    : isEndRace
    ? "This will display the Checkered Flag and finalize penalties. Are you sure you want to end the race?"
    : "This will clear all active drivers, penalties, and flags. All live data will be reset. Start fresh?";

  const actionText = confirmConfig
    ? confirmConfig.confirmText || "CONFIRM"
    : isEndRace
    ? "YES, END RACE"
    : "YES, RESET ALL";

  const isDanger = confirmConfig
    ? confirmConfig.variant !== "warning"
    : isEndRace;

  return (
    <div
      data-testid="confirm-modal"
      className="fixed inset-0 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in duration-150"
    >
      <div className="w-full max-w-sm bg-zinc-950 border border-zinc-800 rounded-2xl shadow-2xl p-6 relative">
        <div className="flex items-center justify-between pb-3 border-b border-zinc-800/80 mb-4">
          <div className="flex items-center gap-2">
            {isEndRace ? (
              <Flag className="w-5 h-5 text-red-500" />
            ) : (
              <AlertTriangle className={`w-5 h-5 ${isDanger ? "text-red-500" : "text-amber-500"}`} />
            )}
            <h2 className="font-orbitron font-bold text-sm text-zinc-100 tracking-wider">
              {title}
            </h2>
          </div>

          <button
            onClick={handleClose}
            className="p-1 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-zinc-300 mb-6 leading-relaxed">
          {message}
        </p>

        <div className="flex items-center justify-end gap-2.5">
          <button
            type="button"
            data-testid="btn-confirm-cancel"
            onClick={handleClose}
            className="px-4 py-2 text-xs font-medium rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-zinc-200 transition-colors"
          >
            {confirmConfig?.cancelText ? confirmConfig.cancelText : "Cancel"}
          </button>

          <button
            type="button"
            disabled={isSubmitting}
            data-testid="btn-confirm-action"
            onClick={handleConfirm}
            className={`px-4 py-2 text-xs font-bold font-orbitron rounded-xl transition-all shadow-md disabled:opacity-50 ${
              isDanger
                ? "bg-red-600 hover:bg-red-500 text-white shadow-red-600/30"
                : "bg-amber-500 hover:bg-amber-400 text-black shadow-amber-500/30"
            }`}
          >
            {actionText}
          </button>
        </div>
      </div>
    </div>
  );
};

