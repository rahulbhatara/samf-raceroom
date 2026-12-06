import React, { useEffect, useState } from "react";
import type { PitCardData } from "./obsTypes";

interface ObsInPitStackProps {
  cars: PitCardData[];
}

interface ObsInPitCardProps {
  car: PitCardData;
}

const ObsInPitCard: React.FC<ObsInPitCardProps> = React.memo(({ car }) => {
  const [currentMs, setCurrentMs] = useState(Date.now());

  useEffect(() => {
    if (car.isCompleted) return;
    const timer = setInterval(() => {
      setCurrentMs(Date.now());
    }, 100);
    return () => clearInterval(timer);
  }, [car.isCompleted]);

  const durationSec =
    car.isCompleted && car.completedDuration !== undefined
      ? car.completedDuration
      : Math.max(0, (currentMs - car.startTime) / 1000);

  const formattedSec = durationSec.toFixed(2);
  const teamColor = car.color || "#dc2626";

  return (
    <div
      data-testid={`obs-pit-card-${car.number}`}
      className="flex flex-col select-none transition-all duration-300 animate-obs-slide-in-right"
      style={{
        filter: "drop-shadow(0 8px 16px rgba(0, 0, 0, 0.8))",
      }}
    >
      {/* ─── Top Row: Number Box + Driver/Team Bar (Slide 1 Layout) ─── */}
      <div className="flex items-stretch h-[28px]">
        {/* Car Number Box */}
        <div
          className="w-[36px] flex items-center justify-center font-black tabular-nums text-sm text-white shrink-0 border border-white/40"
          style={{ backgroundColor: teamColor }}
        >
          {car.number}
        </div>

        {/* Driver Bar with Logo */}
        <div
          className="flex-1 px-2.5 flex items-center gap-2 text-white font-bold text-xs uppercase tracking-wider overflow-hidden border-t border-r border-b border-white/40"
          style={{ backgroundColor: teamColor }}
        >
          {car.teamLogoUrl && (
            <img
              src={car.teamLogoUrl}
              alt=""
              referrerPolicy="no-referrer"
              className="h-4 max-w-[36px] object-contain shrink-0 filter drop-shadow-xs"
              onError={(e) => {
                (e.currentTarget as HTMLElement).style.display = "none";
              }}
            />
          )}
          <span className="truncate font-extrabold text-[13px]">{car.lastName}</span>
        </div>
      </div>

      {/* ─── Bottom Box: IN PIT + Big Digital Seconds ─────────────── */}
      <div
        className={`w-[218px] h-[48px] px-3 flex items-center justify-between border-l border-r border-b border-white/80 transition-colors duration-200 ${
          car.isCompleted
            ? "bg-emerald-950/90 border-emerald-400"
            : "bg-black/95 border-white/80"
        }`}
      >
        <div className="flex flex-col">
          <span className="text-[11px] font-black uppercase tracking-wider text-zinc-300">
            {car.isCompleted ? "OUT PIT" : "IN PIT"}
          </span>
          {car.carClass && (
            <span className="text-[9px] font-mono text-zinc-400 tracking-wider">
              {car.carClass}
            </span>
          )}
        </div>

        <div className="flex items-baseline gap-0.5">
          <span
            className={`font-mono tabular-nums text-3xl font-black tracking-tight ${
              car.isCompleted ? "text-emerald-400" : "text-white"
            }`}
          >
            {formattedSec}
          </span>
          <span className="font-mono text-xs text-zinc-400 font-bold">s</span>
        </div>
      </div>
    </div>
  );
});

ObsInPitCard.displayName = "ObsInPitCard";

export const ObsInPitStack: React.FC<ObsInPitStackProps> = React.memo(({ cars }) => {
  if (!cars || cars.length === 0) return null;

  return (
    <div
      data-testid="obs-in-pit-stack"
      className="flex flex-col-reverse gap-2.5 pointer-events-none select-none"
    >
      {cars.map((car) => (
        <ObsInPitCard key={car.number} car={car} />
      ))}
    </div>
  );
});

ObsInPitStack.displayName = "ObsInPitStack";

