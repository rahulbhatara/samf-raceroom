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
        addToast("Bendera kotak-kotak aktif — balapan diakhiri", "success");
        setActiveModal(null);
      } else if (isResetRace) {
        await api.resetRace();
        setSelectedDriverNumber(null);
        addToast("Sesi balap berhasil direset", "info");
        setActiveModal(null);
      }
    } catch {
      if (confirmConfig) {
        addToast("Aksi gagal dijalankan", "error");
      } else {
        addToast(isEndRace ? "Gagal mengakhiri balapan" : "Gagal mereset sesi balap", "error");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const title = confirmConfig
    ? confirmConfig.title
    : isEndRace
    ? "Akhiri Balapan?"
    : "Reset Sesi Balap?";

  const message = confirmConfig
    ? confirmConfig.message
    : isEndRace
    ? "Aksi ini akan mengaktifkan bendera kotak-kotak dan memfinalisasi catatan penalti. Lanjutkan mengakhiri balapan?"
    : "Aksi ini akan menghapus daftar pembalap aktif, penalti, dan status bendera saat ini. Lanjutkan mulai ulang?";

  const actionText = confirmConfig
    ? confirmConfig.confirmText || "Konfirmasi"
    : isEndRace
    ? "Ya, Akhiri Balapan"
    : "Ya, Reset Semua";

  const isDanger = confirmConfig ? confirmConfig.variant !== "warning" : isEndRace;

  return (
    <ModalShell
      testId="confirm-modal"
      title={title}
      maxWidthClass="max-w-sm"
      icon={
        isEndRace ? (
          <Flag className="w-4 h-4 text-red-400" />
        ) : (
          <AlertTriangle
            className={`w-4 h-4 ${isDanger ? "text-red-400" : "text-amber-400"}`}
          />
        )
      }
      onClose={handleClose}
    >
      <p className="text-xs text-slate-300 leading-relaxed mb-5">{message}</p>

      <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#1E2736]">
        <ActionButton
          variant="secondary"
          size="md"
          data-testid="btn-confirm-cancel"
          onClick={handleClose}
        >
          {confirmConfig?.cancelText || "Batal"}
        </ActionButton>

        <ActionButton
          variant={isDanger ? "danger" : "primary"}
          size="md"
          disabled={isSubmitting}
          data-testid="btn-confirm-action"
          onClick={handleConfirm}
          className={
            isDanger
              ? "bg-red-600 text-white border-red-500 hover:bg-red-500 hover:text-white font-bold"
              : ""
          }
        >
          {isSubmitting ? "Memproses..." : actionText}
        </ActionButton>
      </div>
    </ModalShell>
  );
};
