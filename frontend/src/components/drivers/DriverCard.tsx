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
      className={`group text-left relative w-full rounded-md border p-2.5 flex flex-col justify-between gap-2 overflow-hidden cursor-pointer select-none transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/60 ${
        isSelected
          ? "bg-amber-500/10 border-amber-500"
          : "bg-[#171C26] border-[#2A3242] hover:border-[#3A455A] hover:bg-[#1E2533]"
      }`}
    >
      {/* Top Row: Logo + Car Number + Status */}
      <div className="flex items-center justify-between gap-1.5 w-full">
        <div className="flex items-center gap-1.5 min-w-0">
          <div className="w-6 h-6 rounded bg-[#0D1015] border border-[#2A3242] p-0.5 flex items-center justify-center shrink-0">
            <SafeImage
              src={logo}
              fallbackSrc={CDN_ICONS.DEFAULT_LOGO}
              alt={cleanTeamName || "Team"}
              className="w-full h-full object-contain"
            />
          </div>
          <span className="inline-flex items-center gap-1.5 font-mono font-bold text-xs text-[#F1F5F9] tabular-nums shrink-0">
            <span
              className="w-2 h-2 rounded-xs shrink-0"
              style={{ backgroundColor: liveryColor }}
            />
            #{driver.number}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0 tabular-nums font-mono text-[10px]">
          {classStyle && (
            <span
              className={`px-1 py-0.5 rounded-xs text-[9px] font-bold tracking-wider ${classStyle.bg} ${classStyle.text}`}
            >
              {classStyle.label}
            </span>
          )}
          {driver.black_flag ? (
            <span className="font-bold text-red-400">DSQ</span>
          ) : driver.total_penalty_seconds > 0 ? (
            <span className="font-bold text-red-400">+{driver.total_penalty_seconds}s</span>
          ) : null}
        </div>
      </div>

      {/* Bottom Row: Avatar + Driver & Team */}
      <div className="flex items-center gap-2 w-full min-w-0">
        <div className="w-7 h-8 rounded bg-[#0D1015] border border-[#2A3242] overflow-hidden shrink-0">
          <SafeImage
            src={sanitizeImageUrl(driver.photo_url) || DRIVER_PLACEHOLDER_URL}
            fallbackSrc={DRIVER_PLACEHOLDER_URL}
            alt={driver.name}
            className="w-full h-full object-cover"
          />
        </div>
        <div className="min-w-0 flex-1">
          <span className="font-f1-bold text-xs text-[#F1F5F9] truncate block group-hover:text-amber-300 transition-colors">
            {driver.name}
          </span>
          <span className="text-[11px] text-[#94A3B8] truncate block">
            {cleanTeamName || "Independent"}
          </span>
        </div>
      </div>
    </button>
  );
};
