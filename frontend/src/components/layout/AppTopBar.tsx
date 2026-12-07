import React from "react";
import { CDN_ICONS } from "../../config/cdn";
import { useRaceStore, type AppRoute } from "../../stores/raceStore";
import { SafeImage } from "../ui/Primitives";

export interface AppTopBarProps {
  activeView: "dashboard" | "director" | "stats";
  testId?: string;
  className?: string;
  connectionStatus: "connected" | "disconnected" | "reconnecting";
  raceStateLabel?: string;
  raceStateTone?: "green" | "amber" | "red" | "neutral";
  leaderLap: number;
  totalLaps: number;
  extraMeta?: React.ReactNode;
  rightSlot?: React.ReactNode;
  showAdminNav?: boolean;
}

const CONNECTION_META = {
  connected: { label: "Online", dot: "bg-emerald-400", text: "text-emerald-400" },
  reconnecting: { label: "Syncing", dot: "bg-amber-400", text: "text-amber-400" },
  disconnected: { label: "Offline", dot: "bg-red-500", text: "text-red-400" },
} as const;

const STATE_TONE_CLASSES = {
  green: "text-emerald-400",
  amber: "text-amber-400",
  red: "text-red-400",
  neutral: "text-[#CBD5E1]",
} as const;

export const AppTopBar: React.FC<AppTopBarProps> = ({
  activeView,
  testId = "header",
  className = "",
  connectionStatus,
  raceStateLabel,
  raceStateTone = "amber",
  leaderLap,
  totalLaps,
  extraMeta,
  rightSlot,
  showAdminNav = false,
}) => {
  const setCurrentRoute = useRaceStore((s) => s.setCurrentRoute);
  const setActivePanel = useRaceStore((s) => s.setActivePanel);

  const conn = CONNECTION_META[connectionStatus] || CONNECTION_META.disconnected;

  const navigate = (route: AppRoute, path: string) => {
    setActivePanel(null);
    setCurrentRoute(route);
    if (typeof window !== "undefined") {
      window.history.pushState(null, "", path);
    }
  };

  return (
    <header
      data-testid={testId}
      className={`h-12 bg-[#0D1015] border-b border-[#1E2430] px-4 flex items-center justify-between gap-4 sticky top-0 z-30 select-none ${className}`}
    >
      {/* Zone 1: Brand + Primary Nav */}
      <div className="flex items-center gap-4 min-w-0 shrink-0">
        <div className="flex items-center gap-2 whitespace-nowrap shrink-0">
          <div className="w-6 h-6 rounded bg-[#171C26] border border-[#2A3242] p-0.5 flex items-center justify-center shrink-0">
            <SafeImage
              src={CDN_ICONS.DEFAULT_LOGO}
              alt="SAMC"
              className="w-full h-full object-contain"
            />
          </div>
          <span className="font-orbitron font-bold text-xs tracking-wide text-[#F1F5F9] whitespace-nowrap">
            SAMC RaceRoom
          </span>
        </div>

        {showAdminNav && (
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-1 border-l border-[#1E2430] pl-3"
          >
            <button
              type="button"
              onClick={() => navigate("dashboard", "/dashboard")}
              className={`px-2.5 py-1 rounded text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeView === "dashboard"
                  ? "text-amber-400 bg-amber-500/10"
                  : "text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-[#171C26]"
              }`}
            >
              Race Control
            </button>
            <button
              type="button"
              onClick={() => navigate("director", "/director")}
              className={`px-2.5 py-1 rounded text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeView === "director"
                  ? "text-amber-400 bg-amber-500/10"
                  : "text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-[#171C26]"
              }`}
            >
              Broadcast
            </button>
            <a
              href="/stats"
              target="_blank"
              rel="noreferrer"
              className="px-2.5 py-1 rounded text-xs font-medium whitespace-nowrap shrink-0 text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-[#171C26] transition-colors"
            >
              Telemetry
            </a>
          </nav>
        )}
      </div>

      {/* Zone 2: Live Telemetry Strip */}
      <div
        className={`${
          showAdminNav ? "hidden lg:flex" : "hidden md:flex"
        } items-center gap-2.5 text-xs text-[#CBD5E1] tabular-nums whitespace-nowrap shrink-0`}
      >
        <span data-testid="connection-badge" className="inline-flex items-center gap-1.5">
          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${conn.dot}`} />
          <span className={`font-mono text-[11px] font-semibold uppercase ${conn.text}`}>
            {conn.label}
          </span>
        </span>

        {raceStateLabel && (
          <span
            className={`${showAdminNav ? "hidden xl:inline-flex" : "hidden lg:inline-flex"} items-center gap-2.5`}
          >
            <span className="text-[#2A3242]" aria-hidden="true">/</span>
            <span
              data-testid="race-state-badge"
              className={`font-mono font-bold text-[11px] tracking-wider uppercase ${STATE_TONE_CLASSES[raceStateTone]}`}
            >
              {raceStateLabel}
            </span>
          </span>
        )}

        <span
          className={`${showAdminNav ? "hidden xl:inline-flex" : "hidden lg:inline-flex"} items-center gap-2.5`}
        >
          <span className="text-[#2A3242]" aria-hidden="true">/</span>
          <span data-testid="lap-badge" className="font-mono text-[11px] text-[#94A3B8]">
            LAP <strong className="text-[#F1F5F9]">{leaderLap}</strong>
            {totalLaps > 0 && <span className="text-[#64748B]">/{totalLaps}</span>}
          </span>
        </span>

        {extraMeta && (
          <span
            className={`${showAdminNav ? "hidden xl:inline-flex" : "hidden lg:inline-flex"} items-center gap-2.5`}
          >
            {extraMeta}
          </span>
        )}
      </div>

      {/* Zone 3: Actions */}
      <div className="flex items-center gap-1.5 shrink-0">{rightSlot}</div>
    </header>
  );
};
