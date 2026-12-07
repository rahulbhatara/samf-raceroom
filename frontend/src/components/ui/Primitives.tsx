import React, { useEffect, useState } from "react";
import { ChevronDown, ImageOff, X } from "lucide-react";

/**
 * Shared High-Contrast HMI Design Primitives
 * Flat surfaces separated by crisp 1px borders; zero blur/glow clutter.
 */
export const INPUT_CLASS =
  "w-full h-8 px-2.5 rounded-md bg-[#171C26] border border-[#2A3242] text-xs text-[#F1F5F9] placeholder:text-[#64748B] focus:outline-none focus:border-amber-500 focus-visible:ring-1 focus-visible:ring-amber-500/40 transition-colors disabled:opacity-45";

export const SELECT_CLASS = `${INPUT_CLASS} cursor-pointer`;

export const LABEL_CLASS = "block text-[11px] font-medium text-[#94A3B8] mb-1";

type ButtonVariant = "primary" | "secondary" | "danger" | "success" | "ghost";
type ButtonSize = "sm" | "md" | "lg";

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary:
    "bg-amber-500 text-[#090B0E] border-amber-400 hover:bg-amber-400 font-bold",
  secondary:
    "bg-[#171C26] text-[#E2E8F0] border-[#2A3242] hover:bg-[#1E2533] hover:border-[#3A455A] hover:text-white",
  danger:
    "bg-red-500/10 text-red-400 border-red-500/35 hover:bg-red-500/20 hover:border-red-500/50 hover:text-red-300",
  success:
    "bg-emerald-500 text-[#090B0E] border-emerald-400 hover:bg-emerald-400 font-bold",
  ghost:
    "bg-transparent text-[#94A3B8] border-transparent hover:bg-[#171C26] hover:text-[#F1F5F9]",
};

const BUTTON_SIZES: Record<ButtonSize, string> = {
  sm: "h-7 px-2.5 text-[11px] gap-1.5 rounded-md",
  md: "h-8 px-3 text-xs gap-1.5 rounded-md",
  lg: "h-9 px-3.5 text-xs gap-2 rounded-md",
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
    className={`inline-flex items-center justify-center whitespace-nowrap shrink-0 border font-medium transition-colors duration-150 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/60 ${BUTTON_VARIANTS[variant]} ${BUTTON_SIZES[size]} ${fullWidth ? "w-full" : ""} ${className}`}
    {...rest}
  >
    {children}
  </button>
);

export interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  variant?: "default" | "danger" | "active" | "ghost";
  size?: "xs" | "sm" | "md";
}

const ICON_BUTTON_SIZES: Record<NonNullable<IconButtonProps["size"]>, string> = {
  xs: "w-6 h-6",
  sm: "w-7 h-7",
  md: "w-8 h-8",
};

const ICON_BUTTON_VARIANTS: Record<NonNullable<IconButtonProps["variant"]>, string> = {
  default:
    "bg-[#171C26] text-[#94A3B8] border-[#2A3242] hover:text-[#F1F5F9] hover:bg-[#1E2533] hover:border-[#3A455A]",
  active:
    "bg-amber-500/15 text-amber-400 border-amber-500/45 hover:bg-amber-500/20",
  danger:
    "bg-transparent text-[#94A3B8] border-transparent hover:text-red-400 hover:bg-red-500/15 hover:border-red-500/35",
  ghost:
    "bg-transparent text-[#94A3B8] border-transparent hover:text-[#F1F5F9] hover:bg-[#171C26]",
};

export const IconButton: React.FC<IconButtonProps> = ({
  label,
  title,
  variant = "ghost",
  size = "sm",
  className = "",
  type = "button",
  children,
  ...rest
}) => (
  <button
    type={type}
    aria-label={label}
    title={title ?? label}
    className={`inline-flex items-center justify-center shrink-0 rounded-md border transition-colors duration-150 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/60 ${ICON_BUTTON_SIZES[size]} ${ICON_BUTTON_VARIANTS[variant]} ${className}`}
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
    className={`bg-[#11151C] border border-[#1E2430] rounded-lg flex flex-col ${className}`}
  >
    {(title || headerRight) && (
      <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 border-b border-[#1E2430] shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          {icon && <span className="text-[#64748B] shrink-0">{icon}</span>}
          <div className="min-w-0">
            {title && (
              <h2 className="font-orbitron font-bold text-xs tracking-wide text-[#F1F5F9] truncate">
                {title}
              </h2>
            )}
            {subtitle && (
              <p className="text-[11px] text-[#64748B] truncate mt-0.5">{subtitle}</p>
            )}
          </div>
        </div>
        {headerRight && <div className="flex items-center gap-1.5 shrink-0">{headerRight}</div>}
      </div>
    )}
    <div className={`p-3.5 flex-1 flex flex-col ${bodyClassName}`}>{children}</div>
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
    className={`w-full flex flex-col items-center justify-center text-center rounded-md border border-dashed border-[#2A3242] bg-[#0D1015] ${
      compact ? "py-5 px-4 gap-2" : "py-8 px-5 gap-2"
    } ${className}`}
  >
    <div className="w-8 h-8 rounded-md bg-[#171C26] border border-[#2A3242] flex items-center justify-center text-[#64748B]">
      {icon}
    </div>
    <div className="space-y-0.5 max-w-xs">
      <p className="text-xs font-medium text-[#CBD5E1]">{title}</p>
      {description && <p className="text-[11px] text-[#64748B]">{description}</p>}
    </div>
    {action && <div className="pt-1">{action}</div>}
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
    <div className={`rounded-md border border-[#1E2430] bg-[#0D1015] ${className}`}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left cursor-pointer hover:bg-[#171C26] transition-colors rounded-md"
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xs font-medium text-[#E2E8F0] truncate">{title}</span>
          {summary && <span className="text-[11px] font-mono text-[#64748B] truncate">{summary}</span>}
        </div>
        <ChevronDown
          strokeWidth={1.75}
          className={`w-3.5 h-3.5 text-[#64748B] shrink-0 transition-transform duration-150 ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>
      {open && <div className="px-3 pb-3 pt-2 border-t border-[#1E2430]">{children}</div>}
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
    className="fixed inset-0 bg-black/80 flex items-center justify-center p-4 z-50 animate-fade-in"
    onClick={(e) => {
      if (e.target === e.currentTarget) onClose();
    }}
  >
    <div
      className={`w-full ${maxWidthClass} bg-[#11151C] border border-[#2A3242] rounded-lg overflow-hidden flex flex-col max-h-[90vh]`}
    >
      <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-[#1E2430] bg-[#0D1015] shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          {icon && <span className="text-amber-400 shrink-0">{icon}</span>}
          <h2 className="font-orbitron font-bold text-xs text-[#F1F5F9] tracking-wide truncate">
            {title}
          </h2>
        </div>
        <IconButton label="Close dialog" onClick={onClose}>
          <X strokeWidth={1.75} className="w-4 h-4" />
        </IconButton>
      </div>
      <div className="p-4 overflow-y-auto">{children}</div>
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
 * 3. If both fail or `src` is empty without `fallbackSrc`, renders a clean styled frame.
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
        className={`flex flex-col items-center justify-center gap-1 bg-[#171C26] text-[#64748B] text-[10px] font-medium select-none ${fallbackClassName || className}`}
      >
        <ImageOff strokeWidth={1.75} className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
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
