import React from "react";
import type { DriverState } from "../../types/race";
import { useRaceStore } from "../../stores/raceStore";
import { getTeamLogo, CDN_ICONS, DRIVER_PLACEHOLDER_URL } from "../../config/cdn";
import { getClassBadge } from "../../constants/classes";
import { sanitizeImageUrl } from "../../utils/telemetry";
import { SafeImage } from "../ui/Primitives";

interface DriverCardProps {
  driver: DriverState;
  isSelected: boolean;
  onSelect: () => void;
}

export const DriverCard: React.FC<DriverCardProps> = ({ driver, isSelected, onSelect }) => {
  const teams = useRaceStore((s) => s.teams);
  const classMatch = (driver.team || "").match(/\[(.*?)\]/);
  const carClass = classMatch ? classMatch[1] : null;
  const cleanTeamName = carClass ? driver.team.replace(/\[.*?\]/, "").trim() : driver.team;

  const matchedTeam = teams.find(
    (t) => t.name.trim().toLowerCase() === cleanTeamName.trim().toLowerCase()
  );
  const logo = getTeamLogo(cleanTeamName, matchedTeam?.logo_url);
  const liveryColor = driver.color || matchedTeam?.color || "#F59E0B";
  const classStyle = carClass ? getClassBadge(carClass) : null;

  return (
    <button
      type="button"
      data-testid={`driver-card-${driver.number}`}
      aria-pressed={isSelected}
      onClick={onSelect}
      className={`group text-left relative w-full rounded-xl border p-3 flex flex-col justify-between gap-2.5 overflow-hidden cursor-pointer select-none transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/60 ${
        isSelected
          ? "bg-amber-500/10 border-amber-500 ring-1 ring-amber-500/40"
          : "bg-[#161D29] border-[#273244] hover:border-[#384760] hover:bg-[#1C2534]"
      }`}
    >
      {/* Top Row: Team Logo + Car Number + Semantic Status */}
      <div className="flex items-center justify-between gap-2 w-full">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-md bg-[#0E131B] border border-[#273244] p-1 flex items-center justify-center shrink-0">
            <SafeImage
              src={logo}
              fallbackSrc={CDN_ICONS.DEFAULT_LOGO}
              alt={cleanTeamName || "Logo tim"}
              className="w-full h-full object-contain"
            />
          </div>
          <span className="inline-flex items-center gap-1.5 font-f1-bold text-xs px-2 py-0.5 rounded-md bg-[#0E131B] border border-[#273244] text-[#F3F6FA] tabular-nums shrink-0">
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: liveryColor }}
            />
            #{driver.number}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0 tabular-nums">
          {classStyle && (
            <span
              className={`px-1.5 py-0.5 rounded text-[9px] font-f1-bold tracking-wider ${classStyle.bg} ${classStyle.text}`}
            >
              {classStyle.label}
            </span>
          )}
          {driver.black_flag ? (
            <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-red-500/20 text-red-400 border border-red-500/40">
              DSQ
            </span>
          ) : driver.total_penalty_seconds > 0 ? (
            <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-red-500/15 text-red-300 border border-red-500/35">
              +{driver.total_penalty_seconds}s
            </span>
          ) : null}
        </div>
      </div>

      {/* Bottom Row: Avatar + Driver & Team */}
      <div className="flex items-center gap-2.5 w-full min-w-0">
        <div className="w-8 h-9 rounded-md border border-[#273244] overflow-hidden bg-[#0E131B] shrink-0">
          <SafeImage
            src={sanitizeImageUrl(driver.photo_url) || DRIVER_PLACEHOLDER_URL}
            fallbackSrc={DRIVER_PLACEHOLDER_URL}
            alt={driver.name}
            className="w-full h-full object-cover"
          />
        </div>
        <div className="min-w-0 flex-1">
          <span className="font-f1-bold text-xs text-[#F3F6FA] truncate block group-hover:text-amber-300 transition-colors">
            {driver.name}
          </span>
          <span className="text-[11px] text-slate-400 truncate block mt-0.5">
            {cleanTeamName || "Independen"}
          </span>
        </div>
      </div>
    </button>
  );
};
