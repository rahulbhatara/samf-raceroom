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
  connected: { label: "Terhubung", dot: "bg-emerald-400", text: "text-emerald-400" },
  reconnecting: { label: "Menyambung", dot: "bg-amber-400 animate-pulse", text: "text-amber-400" },
  disconnected: { label: "Terputus", dot: "bg-red-400", text: "text-red-400" },
} as const;

const STATE_TONE_CLASSES = {
  green: "text-emerald-400",
  amber: "text-amber-400",
  red: "text-red-400",
  neutral: "text-slate-300",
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
      className={`h-14 bg-[#0E131B]/95 backdrop-blur-md border-b border-[#1E2736] px-4 sm:px-5 flex items-center justify-between gap-4 sticky top-0 z-30 select-none ${className}`}
    >
      {/* Zone 1: Brand + Primary Route Navigation */}
      <div className="flex items-center gap-5 min-w-0 shrink-0">
        <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
          <div className="w-7 h-7 rounded-lg bg-[#161D29] border border-[#273244] p-1 flex items-center justify-center shrink-0">
            <SafeImage
              src={CDN_ICONS.DEFAULT_LOGO}
              alt="SAMC"
              className="w-full h-full object-contain"
            />
          </div>
          <span className="font-orbitron font-bold text-xs sm:text-sm tracking-wide text-[#F3F6FA] whitespace-nowrap">
            SAMC RaceRoom
          </span>
        </div>

        {showAdminNav && (
          <nav
            aria-label="Navigasi utama"
            className="hidden md:flex items-center gap-1 border-l border-[#1E2736] pl-4"
          >
            <button
              type="button"
              onClick={() => navigate("dashboard", "/dashboard")}
              className={`px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeView === "dashboard"
                  ? "text-amber-400 bg-amber-500/10"
                  : "text-slate-400 hover:text-slate-100 hover:bg-[#161D29]"
              }`}
            >
              Kendali Balap
            </button>
            <button
              type="button"
              onClick={() => navigate("director", "/director")}
              className={`px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeView === "director"
                  ? "text-amber-400 bg-amber-500/10"
                  : "text-slate-400 hover:text-slate-100 hover:bg-[#161D29]"
              }`}
            >
              Studio Siaran
            </button>
            <a
              href="/statistik"
              target="_blank"
              rel="noreferrer"
              className="px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 text-slate-400 hover:text-slate-100 hover:bg-[#161D29] transition-colors"
            >
              Telemetri
            </a>
          </nav>
        )}
      </div>

      {/* Zone 2: Live Race Telemetry Strip (clean unboxed typographic metadata) */}
      <div
        className={`${
          showAdminNav ? "hidden lg:flex" : "hidden md:flex"
        } items-center gap-3 text-xs text-slate-300 tabular-nums whitespace-nowrap shrink-0`}
      >
        <span data-testid="connection-badge" className="inline-flex items-center gap-1.5">
          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${conn.dot}`} />
          <span className={`font-medium ${conn.text}`}>{conn.label}</span>
        </span>

        {raceStateLabel && (
          <span
            className={`${showAdminNav ? "hidden xl:inline-flex" : "hidden lg:inline-flex"} items-center gap-3`}
          >
            <span className="text-slate-700" aria-hidden="true">/</span>
            <span
              data-testid="race-state-badge"
              className={`font-orbitron font-bold text-[11px] tracking-wider uppercase ${STATE_TONE_CLASSES[raceStateTone]}`}
            >
              {raceStateLabel}
            </span>
          </span>
        )}

        <span
          className={`${showAdminNav ? "hidden xl:inline-flex" : "hidden lg:inline-flex"} items-center gap-3`}
        >
          <span className="text-slate-700" aria-hidden="true">/</span>
          <span data-testid="lap-badge" className="font-mono font-semibold text-slate-200">
            LAP <strong className="text-white">{leaderLap}</strong>
            {totalLaps > 0 && <span className="text-slate-500">/{totalLaps}</span>}
          </span>
        </span>

        {extraMeta && (
          <span
            className={`${showAdminNav ? "hidden xl:inline-flex" : "hidden lg:inline-flex"} items-center gap-3`}
          >
            {extraMeta}
          </span>
        )}
      </div>

      {/* Zone 3: Contextual Actions */}
      <div className="flex items-center gap-2 shrink-0">{rightSlot}</div>
    </header>
  );
};
