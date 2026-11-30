import React from "react";
import type { DriverState } from "../../types/race";
import { useRaceStore } from "../../stores/raceStore";
import { getTeamLogo, CDN_ICONS, DRIVER_PLACEHOLDER_URL } from "../../config/cdn";
import { getClassBadge } from "../../constants/classes";
import { sanitizeImageUrl } from "../../utils/telemetry";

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
    <div
      data-testid={`driver-card-${driver.number}`}
      onClick={onSelect}
      style={{
        backgroundColor: driver.color ? `${driver.color}12` : "rgba(24, 24, 27, 0.6)",
        borderColor: isSelected ? undefined : (driver.color ? `${driver.color}35` : undefined),
      }}
      className={`group relative w-full aspect-video rounded-xl border p-3 flex flex-col justify-between overflow-hidden cursor-pointer select-none transition-all duration-150 shadow-sm ${
        isSelected
          ? "border-amber-400 ring-2 ring-amber-400/50 shadow-[0_0_15px_rgba(245,158,11,0.35)] bg-amber-500/15"
          : "border-zinc-800/90 hover:border-zinc-600 hover:bg-zinc-800/50"
      }`}
    >
      {/* Top: Team Logo & Driver Number side-by-side + Badges on Right */}
      <div className="flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-2">
          <img
            src={logo}
            alt={cleanTeamName || "Team logo"}
            className="w-7 h-7 sm:w-8 sm:h-8 object-contain shrink-0 drop-shadow-sm transition-transform group-hover:scale-105"
            onError={(e) => {
              const img = e.target as HTMLImageElement;
              if (img.src !== CDN_ICONS.DEFAULT_LOGO) {
                img.src = CDN_ICONS.DEFAULT_LOGO;
              } else {
                img.style.display = "none";
              }
            }}
          />
          <span
            style={{
              color: liveryColor,
              borderColor: `${liveryColor}40`,
            }}
            className="font-f1-bold font-black text-xs sm:text-sm px-2 py-0.5 rounded-md bg-zinc-950/80 border shrink-0 tracking-tight"
          >
            #{driver.number}
          </span>
        </div>

        {/* Right badges: Class badge and/or Penalty */}
        <div className="flex items-center gap-1 shrink-0">
          {classStyle && (
            <span
              className={`px-1.5 py-0.5 rounded text-[9px] font-f1-bold tracking-widest font-black ${classStyle.bg} ${classStyle.text}`}
            >
              {classStyle.label}
            </span>
          )}
          {driver.black_flag ? (
            <span className="px-1.5 py-0.5 rounded text-[9px] font-f1-bold bg-black text-red-500 border border-red-500 font-bold">
              DSQ
            </span>
          ) : driver.total_penalty_seconds > 0 ? (
            <span className="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold bg-red-500/20 text-red-400 border border-red-500/40">
              +{driver.total_penalty_seconds}s
            </span>
          ) : null}
        </div>
      </div>

      {/* Bottom: Team Name, Driver Photo Avatar & Active Driver Name */}
      <div className="mt-auto pt-1 flex items-center gap-2">
        <div
          className="w-8 h-9 rounded-md border overflow-hidden bg-zinc-950/80 shrink-0 shadow-xs"
          style={{ borderColor: `${liveryColor}50` }}
        >
          <img
            src={sanitizeImageUrl(driver.photo_url) || DRIVER_PLACEHOLDER_URL}
            alt={driver.name}
            className="w-full h-full object-cover"
            onError={(e) => {
              if (e.currentTarget.src !== DRIVER_PLACEHOLDER_URL) {
                e.currentTarget.src = DRIVER_PLACEHOLDER_URL;
              }
            }}
          />
        </div>
        <div className="min-w-0 flex-1">
          {cleanTeamName && (
            <span className="text-[10px] text-zinc-400 truncate block font-sans tracking-tight">
              {cleanTeamName}
            </span>
          )}
          <span className="font-f1-bold font-bold text-xs sm:text-sm text-zinc-100 truncate block tracking-wide group-hover:text-amber-300 transition-colors">
            {driver.name}
          </span>
        </div>
      </div>
    </div>
  );
};
