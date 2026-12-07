import React, { useState } from "react";
import { AlertTriangle, Flag } from "lucide-react";
import { useRaceStore } from "../../stores/raceStore";
import { api } from "../../services/api";
import { ActionButton, ModalShell } from "../ui/Primitives";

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
        addToast("Checkered flag active — race ended", "success");
        setActiveModal(null);
      } else if (isResetRace) {
        await api.resetRace();
        setSelectedDriverNumber(null);
        addToast("Session reset", "info");
        setActiveModal(null);
      }
    } catch {
      if (confirmConfig) {
        addToast("Action failed", "error");
      } else {
        addToast(isEndRace ? "Failed to end race" : "Failed to reset session", "error");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const title = confirmConfig
    ? confirmConfig.title
    : isEndRace
    ? "End Race?"
    : "Reset Session?";

  const message = confirmConfig
    ? confirmConfig.message
    : isEndRace
    ? "Activate checkered flag and finalize current penalty records."
    : "Clear active drivers, penalties, and current track flags.";

  const actionText = confirmConfig
    ? confirmConfig.confirmText || "Confirm"
    : isEndRace
    ? "End Race"
    : "Reset";

  const isDanger = confirmConfig ? confirmConfig.variant !== "warning" : isEndRace;

  return (
    <ModalShell
      testId="confirm-modal"
      title={title}
      maxWidthClass="max-w-sm"
      icon={
        isEndRace ? (
          <Flag className="w-4 h-4 text-red-400" strokeWidth={1.75} />
        ) : (
          <AlertTriangle
            className={`w-4 h-4 ${isDanger ? "text-red-400" : "text-amber-400"}`}
            strokeWidth={1.75}
          />
        )
      }
      onClose={handleClose}
    >
      <p className="text-xs text-slate-300 leading-relaxed mb-4">{message}</p>

      <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#1E2430]">
        <ActionButton
          variant="secondary"
          size="md"
          data-testid="btn-confirm-cancel"
          onClick={handleClose}
        >
          {confirmConfig?.cancelText || "Cancel"}
        </ActionButton>

        <ActionButton
          variant={isDanger ? "danger" : "primary"}
          size="md"
          disabled={isSubmitting}
          data-testid="btn-confirm-action"
          onClick={handleConfirm}
          className={
            isDanger
              ? "bg-red-600 text-white border-red-500 hover:bg-red-500 hover:text-white font-semibold"
              : ""
          }
        >
          {isSubmitting ? "Working..." : actionText}
        </ActionButton>
      </div>
    </ModalShell>
  );
};
