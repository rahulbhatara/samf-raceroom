import React from "react";
import type { LowerThirdEventData } from "./obsTypes";

interface ObsEventLowerThirdProps {
  data: LowerThirdEventData | null;
}

export const ObsEventLowerThird: React.FC<ObsEventLowerThirdProps> = React.memo(({ data }) => {
  if (!data) return null;

  const teamColor = data.color || "#c00000";
  const isPitExit = data.eventTag === "PIT EXIT";
  const accentColor = isPitExit ? "#10b981" : data.carClass === "HYPERCAR" ? "#7030A0" : teamColor;
  const tagColor = isPitExit ? "#10b981" : "#ffffff";

  return (
    <div
      data-testid="obs-event-lower-third"
      className="flex items-stretch select-none text-white pointer-events-none transition-all duration-300 animate-obs-slide-in-right"
      style={{
        width: "600px",
        height: "82px",
        backgroundColor: "rgba(10, 12, 18, 0.95)",
        border: "1.5px solid #ffffff",
        filter: "drop-shadow(0 12px 28px rgba(0, 0, 0, 0.85))",
      }}
    >
      {/* ─── 1. Left: Car Number Box (Slide 2: 70px width) ────────── */}
      <div
        className="w-[74px] shrink-0 flex items-center justify-center font-black tabular-nums text-3xl text-white border-r border-white"
        style={{ backgroundColor: teamColor }}
      >
        {data.number}
      </div>

      {/* ─── 2. Middle: Driver Names & Team Name (Slide 2 Layout) ─── */}
      <div className="flex-1 px-4 py-1.5 flex flex-col justify-center overflow-hidden">
        {/* First Name */}
        {data.firstName && (
          <span className="text-sm font-normal text-zinc-100 tracking-wide leading-none truncate">
            {data.firstName}
          </span>
        )}

        {/* Last Name (Large, Bold, Class Accent Color) */}
        <span
          className="text-2xl font-black uppercase tracking-wider leading-tight truncate"
          style={{ color: accentColor }}
        >
          {data.lastName}
        </span>

        {/* Team Name and Logo */}
        <div className="flex items-center gap-2 mt-1 overflow-hidden">
          {data.teamLogoUrl && (
            <img
              src={data.teamLogoUrl}
              alt=""
              referrerPolicy="no-referrer"
              className="h-5 max-w-[50px] object-contain shrink-0 filter drop-shadow-xs"
              onError={(e) => {
                (e.currentTarget as HTMLElement).style.display = "none";
              }}
            />
          )}
          <span className="text-[11px] font-bold text-zinc-300 tracking-wider truncate uppercase">
            {data.team}
          </span>
        </div>
      </div>

      {/* ─── 3. Right: Event Status Tag (Slide 2: NEW RACE LEADER) ── */}
      <div className="px-5 shrink-0 flex flex-col items-end justify-center border-l border-white/20 bg-white/5">
        <span
          className="font-mono text-base font-black tracking-widest uppercase truncate"
          style={{ color: tagColor }}
        >
          {data.eventTag}
        </span>
        {data.subtext && (
          <span
            className="text-xs font-bold font-mono tabular-nums tracking-wider uppercase mt-0.5"
            style={{ color: accentColor }}
          >
            {data.subtext}
          </span>
        )}
      </div>
    </div>
  );
});

ObsEventLowerThird.displayName = "ObsEventLowerThird";

