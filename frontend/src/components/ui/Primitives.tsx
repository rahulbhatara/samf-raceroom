import React, { useEffect, useState } from "react";
import { ChevronDown, ImageOff, X } from "lucide-react";

/**
 * Shared Design Tokens & Style Constants (SAMC Race Control Dark Telemetry System)
 */
export const INPUT_CLASS =
  "w-full px-3 py-2 rounded-lg bg-[#161D29] border border-[#273244] text-xs text-[#F3F6FA] placeholder:text-slate-500 focus:outline-none focus:border-amber-500 focus-visible:ring-2 focus-visible:ring-amber-500/30 transition-colors disabled:opacity-50";

export const SELECT_CLASS = `${INPUT_CLASS} cursor-pointer`;

export const LABEL_CLASS = "block text-[11px] font-medium text-slate-400 mb-1.5";

type ButtonVariant = "primary" | "secondary" | "danger" | "success" | "ghost";
type ButtonSize = "sm" | "md" | "lg";

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary:
    "bg-amber-500 text-[#0A0D12] border-amber-400 hover:bg-amber-400 font-bold",
  secondary:
    "bg-[#161D29] text-slate-200 border-[#273244] hover:bg-[#1C2534] hover:border-[#384760] hover:text-white",
  danger:
    "bg-red-500/15 text-red-300 border-red-500/40 hover:bg-red-500/25 hover:text-red-200",
  success:
    "bg-emerald-500 text-[#0A0D12] border-emerald-400 hover:bg-emerald-400 font-bold",
  ghost:
    "bg-transparent text-slate-400 border-transparent hover:bg-[#161D29] hover:text-slate-100",
};

const BUTTON_SIZES: Record<ButtonSize, string> = {
  sm: "h-8 px-2.5 text-[11px] gap-1.5 rounded-lg",
  md: "h-9 px-3.5 text-xs gap-2 rounded-lg",
  lg: "h-10 px-4 text-xs gap-2 rounded-lg",
};

export interface ActionButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
}

export const ActionButton: React.FC<ActionButtonProps> = ({
  variant = "secondary",
  size = "md",
  fullWidth = false,
  className = "",
  type = "button",
  children,
  ...rest
}) => (
  <button
    type={type}
    className={`inline-flex items-center justify-center whitespace-nowrap shrink-0 border font-medium transition-colors duration-150 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/60 ${BUTTON_VARIANTS[variant]} ${BUTTON_SIZES[size]} ${fullWidth ? "w-full" : ""} ${className}`}
    {...rest}
  >
    {children}
  </button>
);

export interface PanelCardProps {
  title?: string;
  subtitle?: string;
  icon?: React.ReactNode;
  headerRight?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
  testId?: string;
}

export const PanelCard: React.FC<PanelCardProps> = ({
  title,
  subtitle,
  icon,
  headerRight,
  children,
  className = "",
  bodyClassName = "",
  testId,
}) => (
  <section
    data-testid={testId}
    className={`bg-[#11161F] border border-[#1E2736] rounded-xl flex flex-col ${className}`}
  >
    {(title || headerRight) && (
      <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-[#1E2736] shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          {icon && <span className="text-slate-400 shrink-0">{icon}</span>}
          <div className="min-w-0">
            {title && (
              <h2 className="font-orbitron font-bold text-xs tracking-wide text-[#F3F6FA] truncate">
                {title}
              </h2>
            )}
            {subtitle && (
              <p className="text-[11px] text-slate-400 truncate mt-0.5">{subtitle}</p>
            )}
          </div>
        </div>
        {headerRight && <div className="flex items-center gap-2 shrink-0">{headerRight}</div>}
      </div>
    )}
    <div className={`p-4 flex-1 flex flex-col ${bodyClassName}`}>{children}</div>
  </section>
);

export interface EmptyStateProps {
  icon: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
  compact?: boolean;
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  description,
  action,
  compact = false,
  className = "",
}) => (
  <div
    className={`w-full flex flex-col items-center justify-center text-center rounded-xl border border-dashed border-[#273244] bg-[#0E131B]/70 ${
      compact ? "py-6 px-4 gap-2" : "py-10 px-6 gap-2.5"
    } ${className}`}
  >
    <div className="w-10 h-10 rounded-lg bg-[#161D29] border border-[#273244] flex items-center justify-center text-slate-400">
      {icon}
    </div>
    <div className="space-y-1 max-w-xs">
      <p className="text-xs font-semibold text-slate-200">{title}</p>
      {description && <p className="text-[11px] text-slate-400 leading-relaxed">{description}</p>}
    </div>
    {action && <div className="pt-1.5">{action}</div>}
  </div>
);

export interface CollapsibleSectionProps {
  title: string;
  summary?: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
  className?: string;
}

export const CollapsibleSection: React.FC<CollapsibleSectionProps> = ({
  title,
  summary,
  defaultOpen = false,
  children,
  className = "",
}) => {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className={`rounded-lg border border-[#1E2736] bg-[#0E131B]/60 ${className}`}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="w-full px-3 py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer hover:bg-[#161D29]/60 transition-colors rounded-lg"
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xs font-semibold text-slate-200 truncate">{title}</span>
          {summary && <span className="text-[11px] text-slate-500 truncate">{summary}</span>}
        </div>
        <ChevronDown
          className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform duration-150 ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>
      {open && <div className="px-3 pb-3 pt-1 border-t border-[#1E2736]">{children}</div>}
    </div>
  );
};

export interface ModalShellProps {
  title: string;
  icon?: React.ReactNode;
  onClose: () => void;
  testId?: string;
  maxWidthClass?: string;
  children: React.ReactNode;
}

export const ModalShell: React.FC<ModalShellProps> = ({
  title,
  icon,
  onClose,
  testId,
  maxWidthClass = "max-w-md",
  children,
}) => (
  <div
    data-testid={testId}
    role="dialog"
    aria-modal="true"
    className="fixed inset-0 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in"
    onClick={(e) => {
      if (e.target === e.currentTarget) onClose();
    }}
  >
    <div
      className={`w-full ${maxWidthClass} bg-[#11161F] border border-[#2C384D] rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]`}
    >
      <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-[#1E2736] shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          {icon && <span className="text-amber-400 shrink-0">{icon}</span>}
          <h2 className="font-orbitron font-bold text-sm text-[#F3F6FA] tracking-wide truncate">
            {title}
          </h2>
        </div>
        <button
          type="button"
          aria-label="Tutup dialog"
          onClick={onClose}
          className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-[#161D29] transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="p-5 overflow-y-auto">{children}</div>
    </div>
  </div>
);

export interface SafeImageProps {
  src?: string | null;
  fallbackSrc?: string;
  alt: string;
  className?: string;
  fallbackClassName?: string;
  fallbackLabel?: string;
  testId?: string;
}

/**
 * Resilient image component:
 * 1. Tries `src` with referrerPolicy="no-referrer".
 * 2. On error, falls back to local `fallbackSrc` (if provided and different).
 * 3. If both fail or `src` is empty without `fallbackSrc`, renders a clean styled frame (never a broken <img>).
 */
export const SafeImage: React.FC<SafeImageProps> = ({
  src,
  fallbackSrc,
  alt,
  className = "w-full h-full object-contain",
  fallbackClassName = "",
  fallbackLabel,
  testId,
}) => {
  const initial = src || fallbackSrc || "";
  const [activeSrc, setActiveSrc] = useState<string>(initial);
  const [failed, setFailed] = useState<boolean>(!initial);

  useEffect(() => {
    const next = src || fallbackSrc || "";
    setActiveSrc(next);
    setFailed(!next);
  }, [src, fallbackSrc]);

  if (failed || !activeSrc) {
    return (
      <div
        data-testid={testId}
        aria-label={alt}
        className={`flex flex-col items-center justify-center gap-1 bg-[#161D29] text-slate-500 text-[10px] font-medium select-none ${fallbackClassName || className}`}
      >
        <ImageOff className="w-4 h-4 text-slate-500 shrink-0" />
        {fallbackLabel && <span className="truncate max-w-full px-1">{fallbackLabel}</span>}
      </div>
    );
  }

  return (
    <img
      data-testid={testId}
      src={activeSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      className={className}
      onError={() => {
        if (fallbackSrc && activeSrc !== fallbackSrc) {
          setActiveSrc(fallbackSrc);
        } else {
          setFailed(true);
        }
      }}
    />
  );
};
