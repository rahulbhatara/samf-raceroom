import React from "react";
import { X, CheckCircle2, AlertTriangle, AlertCircle, Info } from "lucide-react";
import { useRaceStore, type ToastItem } from "../../stores/raceStore";

export const ToastContainer: React.FC = () => {
  const toasts = useRaceStore((s) => s.toasts);
  const removeToast = useRaceStore((s) => s.removeToast);

  if (toasts.length === 0) return null;

  const getToastIcon = (type: ToastItem["type"]) => {
    switch (type) {
      case "success":
        return <CheckCircle2 strokeWidth={1.75} className="w-3.5 h-3.5 text-emerald-400 shrink-0" />;
      case "error":
        return <AlertCircle strokeWidth={1.75} className="w-3.5 h-3.5 text-red-400 shrink-0" />;
      case "warning":
        return <AlertTriangle strokeWidth={1.75} className="w-3.5 h-3.5 text-amber-400 shrink-0" />;
      case "info":
      default:
        return <Info strokeWidth={1.75} className="w-3.5 h-3.5 text-sky-400 shrink-0" />;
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
        return "border-[#2A3242]";
    }
  };

  return (
    <div
      data-testid="toast-container"
      className="fixed top-14 right-4 z-50 flex flex-col gap-1.5 max-w-sm pointer-events-none"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          data-testid={`toast-${toast.id}`}
          role="status"
          className={`pointer-events-auto flex items-center justify-between gap-2.5 px-3 py-2 rounded-md bg-[#11151C] border text-[#F1F5F9] animate-fade-in ${getToastBorder(
            toast.type
          )}`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {getToastIcon(toast.type)}
            <span className="text-xs font-medium leading-snug break-words">{toast.message}</span>
          </div>

          <button
            type="button"
            aria-label="Dismiss notification"
            title="Dismiss"
            onClick={() => removeToast(toast.id)}
            className="p-1 rounded text-[#64748B] hover:text-[#F1F5F9] hover:bg-[#171C26] transition-colors shrink-0 cursor-pointer"
          >
            <X strokeWidth={1.75} className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
};
