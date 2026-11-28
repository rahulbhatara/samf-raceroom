import React from "react";
import { useRaceStore } from "../../stores/raceStore";
import { CDN_ICONS } from "../../config/cdn";
import { useStartLightsCountdown } from "../../hooks/useStartLightsCountdown";
import { resolveActiveFlag } from "../../utils/flagUtils";

export const FlagPreviewBar: React.FC = () => {
  const flags = useRaceStore((s) => s.flags);
  const flagEvents = useRaceStore((s) => s.flagEvents);

  const isSequenceActive = flagEvents.sequence_start_time > 0;
  const activeLightsCount = useStartLightsCountdown(isSequenceActive, flagEvents.sequence_start_time);
  const resolved = resolveActiveFlag(flags);

  // Compute flag banner presentation
  const renderFlagBanner = () => {
    switch (resolved.type) {
      case "red":
        return (
          <div
            data-testid="flag-banner"
            className="w-full py-2 px-6 rounded-md text-center font-orbitron text-sm sm:text-base font-bold tracking-widest text-white bg-red-600 border border-red-500 shadow-sm"
          >
            RED FLAG
          </div>
        );
      case "sc_ending":
        return (
          <div
            data-testid="flag-banner"
            className="w-full py-2 px-6 rounded-md text-center font-orbitron text-sm sm:text-base font-bold tracking-widest text-white bg-orange-500 border border-orange-400 shadow-sm flex items-center justify-center gap-3"
          >
            <img src={CDN_ICONS.SAFETY_CAR} alt="Safety Car" className="h-4 sm:h-5 brightness-0 invert object-contain" />
            <span>SC ENDING IN THIS LAP</span>
            <img src={CDN_ICONS.SAFETY_CAR} alt="Safety Car" className="h-4 sm:h-5 brightness-0 invert object-contain" />
          </div>
        );
      case "sc":
        return (
          <div
            data-testid="flag-banner"
            className="w-full py-2 px-6 rounded-md text-center font-orbitron text-sm sm:text-base font-bold tracking-widest text-black bg-amber-400 border border-amber-300 shadow-sm flex items-center justify-center gap-3"
          >
            <img src={CDN_ICONS.SAFETY_CAR} alt="Safety Car" className="h-4 sm:h-5 brightness-0 object-contain" />
            <span>SAFETY CAR</span>
            <img src={CDN_ICONS.SAFETY_CAR} alt="Safety Car" className="h-4 sm:h-5 brightness-0 object-contain" />
          </div>
        );
      case "yellow":
        return (
          <div
            data-testid="flag-banner"
            className="w-full py-2 px-6 rounded-md text-center font-orbitron text-sm sm:text-base font-bold tracking-widest text-black bg-yellow-400 border border-yellow-300 shadow-sm"
          >
            {resolved.label}
          </div>
        );
      case "formation":
        return (
          <div
            data-testid="flag-banner"
            className="w-full py-2 px-6 rounded-md text-center font-orbitron text-sm sm:text-base font-bold tracking-widest text-black bg-zinc-200 border border-zinc-100 shadow-sm"
          >
            FORMATION LAP
          </div>
        );
      case "green":
        return (
          <div
            data-testid="flag-banner"
            className="w-full py-2 px-6 rounded-md text-center font-orbitron text-sm sm:text-base font-bold tracking-widest text-black bg-emerald-400 border border-emerald-300 shadow-sm"
          >
            GREEN FLAG
          </div>
        );
      case "checkered":
        return (
          <div
            data-testid="flag-banner"
            className="w-full py-2 px-6 rounded-md text-center font-orbitron text-sm sm:text-base font-bold tracking-widest text-white bg-zinc-900 border border-zinc-700 shadow-sm"
          >
            CHECKERED FLAG
          </div>
        );
      default:
        return (
          <div
            data-testid="flag-none"
            className="w-full py-1.5 px-4 text-center text-xs font-mono text-zinc-500 bg-zinc-950/40 rounded-md border border-zinc-800/40 flex items-center justify-center gap-2"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-zinc-600" />
            <span>No flag displayed</span>
          </div>
        );
    }
  };

  return (
    <div
      data-testid="flag-preview-bar"
      className="bg-zinc-900/60 backdrop-blur-md border border-zinc-800/80 rounded-lg p-1.5 shadow-sm flex items-center justify-center min-h-10"
    >
      {isSequenceActive ? (
        <div data-testid="start-lights" className="flex items-center justify-center gap-3.5 py-1 px-5 bg-zinc-950/90 rounded-md border border-zinc-800">
          {[1, 2, 3, 4, 5].map((lightNum) => (
            <div
              key={lightNum}
              data-testid={`light-${lightNum}`}
              className={`w-5.5 h-5.5 rounded-full border transition-colors duration-150 ${
                activeLightsCount >= lightNum
                  ? "bg-red-600 border-red-400 shadow-[0_0_12px_#ef4444]"
                  : "bg-zinc-800 border-zinc-700 opacity-30"
              }`}
            />
          ))}
        </div>
      ) : (
        renderFlagBanner()
      )}
    </div>
  );
};

