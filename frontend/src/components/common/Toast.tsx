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
        return <CheckCircle className="w-4 h-4 text-emerald-400" />;
      case "error":
        return <AlertCircle className="w-4 h-4 text-red-400" />;
      case "warning":
        return <AlertTriangle className="w-4 h-4 text-amber-400" />;
      case "info":
      default:
        return <Info className="w-4 h-4 text-blue-400" />;
    }
  };

  const getToastStyles = (type: ToastItem["type"]) => {
    switch (type) {
      case "success":
        return "bg-emerald-950/90 border-emerald-500/40 text-emerald-200";
      case "error":
        return "bg-red-950/90 border-red-500/40 text-red-200";
      case "warning":
        return "bg-amber-950/90 border-amber-500/40 text-amber-200";
      case "info":
      default:
        return "bg-blue-950/90 border-blue-500/40 text-blue-200";
    }
  };

  return (
    <div
      data-testid="toast-container"
      className="fixed bottom-5 right-5 z-50 flex flex-col gap-2.5 max-w-sm pointer-events-none"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          data-testid={`toast-${toast.id}`}
          className={`pointer-events-auto flex items-center justify-between gap-3 px-4 py-3 rounded-xl border backdrop-blur-md shadow-2xl transition-all duration-200 animate-in slide-in-from-bottom-2 duration-150 ${getToastStyles(
            toast.type
          )}`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            {getToastIcon(toast.type)}
            <span className="text-xs font-medium truncate">{toast.message}</span>
          </div>

          <button
            onClick={() => removeToast(toast.id)}
            className="p-1 rounded-md text-zinc-400 hover:text-white transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
};

