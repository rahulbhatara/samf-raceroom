import React from "react";
import { X, CheckCircle, AlertTriangle, AlertCircle, Info } from "lucide-react";
import { useRaceStore, type ToastItem } from "../../stores/raceStore";

export const ToastContainer: React.FC = () => {
  const toasts = useRaceStore((s) => s.toasts);
  const removeToast = useRaceStore((s) => s.removeToast);

  if (toasts.length === 0) return null;

  const getToastIcon = (type: ToastItem["type"]) => {
    switch (type) {
      case "success":
        return <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0" />;
      case "error":
        return <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />;
      case "warning":
        return <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />;
      case "info":
      default:
        return <Info className="w-4 h-4 text-sky-400 shrink-0" />;
    }
  };

  const getToastBorder = (type: ToastItem["type"]) => {
    switch (type) {
      case "success":
        return "border-emerald-500/40";
      case "error":
        return "border-red-500/40";
      case "warning":
        return "border-amber-500/40";
      case "info":
      default:
        return "border-sky-500/40";
    }
  };

  return (
    <div
      data-testid="toast-container"
      className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 max-w-sm pointer-events-none"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          data-testid={`toast-${toast.id}`}
          role="status"
          className={`pointer-events-auto flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-[#11161F]/95 border text-slate-100 backdrop-blur-md shadow-2xl animate-fade-in ${getToastBorder(
            toast.type
          )}`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            {getToastIcon(toast.type)}
            <span className="text-xs font-medium leading-snug break-words">{toast.message}</span>
          </div>

          <button
            type="button"
            aria-label="Tutup notifikasi"
            onClick={() => removeToast(toast.id)}
            className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-[#161D29] transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
};
