import React from "react";
import type { BattleDriver } from "./obsTypes";
import { toHexAlpha } from "../../utils/formatters";

interface ObsBattleBarProps {
  leader: BattleDriver;
  chaser: BattleDriver;
  gapSeconds: number;
  battleTitle?: string;
}

function getClassColor(carClass?: string): string {
  if (!carClass) return "#52525b";
  const norm = carClass.toUpperCase();
  if (norm.includes("HYPER") || norm.includes("LMH")) return "#7030A0";
  if (norm.includes("LMP2")) return "#2563eb";
  if (norm.includes("GT3")) return "#d97706";
  return "#0284c7";
}

export const ObsBattleBar: React.FC<ObsBattleBarProps> = React.memo(({
  leader,
  chaser,
  gapSeconds,
  battleTitle,
}) => {
  const leaderColor = leader.color || "#c00000";
  const chaserColor = chaser.color || "#2563eb";
  const carClass = leader.carClass || chaser.carClass;

  const formattedGap = `+ ${gapSeconds.toFixed(3).replace(".", ",")}s`;

  return (
    <div
      data-testid="obs-battle-bar"
      className="flex items-stretch select-none text-white pointer-events-none transition-all duration-300 animate-obs-slide-in-right"
      style={{
        width: "752px",
        height: "74px",
        backgroundColor: "rgba(10, 12, 18, 0.95)",
        border: "1.5px solid #ffffff",
        filter: "drop-shadow(0 12px 28px rgba(0, 0, 0, 0.85))",
      }}
    >
      {/* ─── 1. Left: Leader Car Number (58px width) ───────────────── */}
      <div
        className="w-[58px] shrink-0 flex items-center justify-center font-black text-3xl text-white border-r border-white"
        style={{ backgroundColor: leaderColor }}
      >
        {leader.number}
      </div>

      {/* ─── 2. Leader Details ────────────────────────────────────── */}
      <div className="flex-1 px-3 py-1 flex flex-col justify-center overflow-hidden">
        {leader.firstName && (
          <span className="text-xs font-normal text-zinc-200 tracking-wide leading-none truncate">
            {leader.firstName}
          </span>
        )}
        <span className="text-xl font-black uppercase tracking-wider leading-tight text-white truncate">
          {leader.lastName || leader.name}
        </span>
        <div className="flex items-center gap-2 mt-1 overflow-hidden">
          {leader.teamLogoUrl && (
            <img
              src={leader.teamLogoUrl}
              alt=""
              className="h-5 max-w-[52px] object-contain shrink-0 filter drop-shadow-xs"
              onError={(e) => {
                (e.currentTarget as HTMLElement).style.display = "none";
              }}
            />
          )}
          <span className="text-[11px] font-bold text-zinc-300 tracking-wider truncate uppercase">
            {leader.team}
          </span>
        </div>
      </div>

      {/* ─── 3. Center: Gap Delta Box (200px width) ───────────────── */}
      <div className="w-[190px] shrink-0 flex flex-col items-center justify-center border-l border-r border-white bg-black/60 px-2 py-0.5">
        {carClass && (
          <span
            className="px-1.5 py-0.2 rounded text-[9px] font-black font-mono tracking-wider text-white uppercase mb-0.5 shadow-xs"
            style={{ backgroundColor: getClassColor(carClass) }}
          >
            {carClass}
          </span>
        )}
        <span
          className="font-mono text-2xl font-black tracking-tight leading-none"
          style={{ color: "#70AD47" }}
        >
          {formattedGap}
        </span>
        <span className="text-[10px] font-bold uppercase tracking-wider text-white mt-0.5 text-center truncate max-w-[180px]">
          {battleTitle || "Current Gap"}
        </span>
      </div>

      {/* ─── 4. Chaser Details (Right-Aligned) ────────────────────── */}
      <div className="flex-1 px-3 py-1 flex flex-col justify-center items-end text-right overflow-hidden">
        {chaser.firstName && (
          <span className="text-xs font-normal text-zinc-200 tracking-wide leading-none truncate">
            {chaser.firstName}
          </span>
        )}
        <span className="text-xl font-black uppercase tracking-wider leading-tight text-white truncate">
          {chaser.lastName || chaser.name}
        </span>
        <div className="flex items-center gap-2 mt-1 overflow-hidden justify-end">
          <span className="text-[11px] font-bold text-zinc-300 tracking-wider truncate uppercase">
            {chaser.team}
          </span>
          {chaser.teamLogoUrl && (
            <img
              src={chaser.teamLogoUrl}
              alt=""
              className="h-5 max-w-[52px] object-contain shrink-0 filter drop-shadow-xs"
              onError={(e) => {
                (e.currentTarget as HTMLElement).style.display = "none";
              }}
            />
          )}
        </div>
      </div>

      {/* ─── 5. Right: Chaser Car Number (58px width) ──────────────── */}
      <div
        className="w-[58px] shrink-0 flex items-center justify-center font-black text-3xl text-white border-l border-white"
        style={{
          backgroundColor: chaserColor ? toHexAlpha(chaserColor, "44") : "transparent",
        }}
      >
        {chaser.number}
      </div>
    </div>
  );
});

ObsBattleBar.displayName = "ObsBattleBar";

