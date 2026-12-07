import React from "react";
import { MapPin, ShieldCheck } from "lucide-react";
import { useRaceStore } from "../../stores/raceStore";
import { CDN_ICONS } from "../../config/cdn";
import { useStartLightsCountdown } from "../../hooks/useStartLightsCountdown";
import { resolveActiveFlag } from "../../utils/flagUtils";
import { PanelCard, SafeImage } from "../ui/Primitives";

const MODE_LABELS: Record<string, string> = {
  sprint: "Sprint",
  qualifying: "Qualifying",
  endurance: "WEC",
};

const FLAG_DISPLAY_LABELS: Record<string, string> = {
  red: "RED FLAG",
  sc_ending: "SC IN THIS LAP",
  sc: "SAFETY CAR",
  formation: "FORMATION LAP",
  green: "GREEN FLAG",
  checkered: "CHECKERED FLAG",
};

export const FlagPreviewBar: React.FC = () => {
  const flags = useRaceStore((s) => s.flags);
  const flagEvents = useRaceStore((s) => s.flagEvents);
  const trackName = useRaceStore((s) => s.trackName);
  const sessionMode = useRaceStore((s) => s.sessionMode);
  const driversCount = useRaceStore((s) => s.drivers.length);

  const isSequenceActive = flagEvents.sequence_start_time > 0;
  const activeLightsCount = useStartLightsCountdown(isSequenceActive, flagEvents.sequence_start_time);
  const resolved = resolveActiveFlag(flags);

  const renderFlagBanner = () => {
    const bannerBase =
      "w-full py-3 px-4 rounded-md text-center font-orbitron text-sm font-bold tracking-wider border flex items-center justify-center gap-2.5";

    switch (resolved.type) {
      case "red":
        return (
          <div data-testid="flag-banner" className={`${bannerBase} text-white bg-red-600 border-red-500`}>
            {FLAG_DISPLAY_LABELS.red}
          </div>
        );
      case "sc_ending":
        return (
          <div data-testid="flag-banner" className={`${bannerBase} text-white bg-orange-500 border-orange-400`}>
            <SafeImage src={CDN_ICONS.SAFETY_CAR} alt="Safety Car" className="h-4 brightness-0 invert object-contain" />
            <span>{FLAG_DISPLAY_LABELS.sc_ending}</span>
          </div>
        );
      case "sc":
        return (
          <div data-testid="flag-banner" className={`${bannerBase} text-[#090B0E] bg-amber-400 border-amber-300`}>
            <SafeImage src={CDN_ICONS.SAFETY_CAR} alt="Safety Car" className="h-4 brightness-0 object-contain" />
            <span>{FLAG_DISPLAY_LABELS.sc}</span>
          </div>
        );
      case "yellow":
        return (
          <div data-testid="flag-banner" className={`${bannerBase} text-[#090B0E] bg-yellow-400 border-yellow-300`}>
            {resolved.label}
          </div>
        );
      case "formation":
        return (
          <div data-testid="flag-banner" className={`${bannerBase} text-[#090B0E] bg-slate-200 border-slate-100`}>
            {FLAG_DISPLAY_LABELS.formation}
          </div>
        );
      case "green":
        return (
          <div data-testid="flag-banner" className={`${bannerBase} text-[#090B0E] bg-emerald-400 border-emerald-300`}>
            {FLAG_DISPLAY_LABELS.green}
          </div>
        );
      case "checkered":
        return (
          <div data-testid="flag-banner" className={`${bannerBase} text-white bg-[#171C26] border-[#3A455A]`}>
            {FLAG_DISPLAY_LABELS.checkered}
          </div>
        );
      default:
        return (
          <div
            data-testid="flag-none"
            className="w-full py-3 px-3.5 rounded-md bg-[#0D1015] border border-[#1E2430] flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2 min-w-0">
              <ShieldCheck strokeWidth={1.75} className="w-4 h-4 text-[#64748B] shrink-0" />
              <span className="text-xs font-medium text-[#CBD5E1] truncate">Track Clear</span>
            </div>
            <span className="text-[11px] font-mono text-[#64748B] shrink-0">STANDBY</span>
          </div>
        );
    }
  };

  return (
    <PanelCard
      testId="flag-preview-bar"
      title="Track Status"
      headerRight={
        <span className="text-[11px] font-mono text-[#94A3B8]">
          {MODE_LABELS[sessionMode] || sessionMode}
        </span>
      }
      className="h-full"
      bodyClassName="justify-between gap-2.5"
    >
      <div className="flex-1 flex items-center justify-center">
        {isSequenceActive ? (
          <div
            data-testid="start-lights"
            className="w-full flex flex-col items-center justify-center gap-2 py-2.5 px-4 bg-[#090B0E] rounded-md border border-[#2A3242]"
          >
            <div className="flex items-center justify-center gap-3">
              {[1, 2, 3, 4, 5].map((lightNum) => (
                <div
                  key={lightNum}
                  data-testid={`light-${lightNum}`}
                  className={`w-5 h-5 rounded-full border transition-colors duration-150 ${
                    activeLightsCount >= lightNum
                      ? "bg-red-600 border-red-400"
                      : "bg-[#171C26] border-[#2A3242] opacity-40"
                  }`}
                />
              ))}
            </div>
            <span className="text-[10px] font-mono font-bold text-red-400 tracking-wider">
              START SEQUENCE
            </span>
          </div>
        ) : (
          renderFlagBanner()
        )}
      </div>

      {/* Compact Session Meta */}
      <div className="flex items-center justify-between gap-3 pt-2 border-t border-[#1E2430] text-[11px] text-[#94A3B8] tabular-nums">
        <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
          <MapPin strokeWidth={1.75} className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
          <span className="truncate">{trackName || "No track loaded"}</span>
        </span>
        <span className="shrink-0 font-mono text-[#94A3B8]">
          <strong className="text-[#F1F5F9]">{driversCount}</strong> Cars
        </span>
      </div>
    </PanelCard>
  );
};
