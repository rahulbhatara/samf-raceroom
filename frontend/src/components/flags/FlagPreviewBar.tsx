import React from "react";
import { MapPin, ShieldCheck } from "lucide-react";
import { useRaceStore } from "../../stores/raceStore";
import { CDN_ICONS } from "../../config/cdn";
import { useStartLightsCountdown } from "../../hooks/useStartLightsCountdown";
import { resolveActiveFlag } from "../../utils/flagUtils";
import { PanelCard, SafeImage } from "../ui/Primitives";

const MODE_LABELS: Record<string, string> = {
  sprint: "Balap Sprint",
  qualifying: "Kualifikasi",
  endurance: "Ketahanan WEC",
};

const FLAG_DISPLAY_LABELS: Record<string, string> = {
  red: "BENDERA MERAH",
  sc_ending: "SAFETY CAR BERAKHIR LAP INI",
  sc: "SAFETY CAR",
  formation: "LAP FORMASI",
  green: "BENDERA HIJAU",
  checkered: "BENDERA KOTAK-KOTAK",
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
      "w-full py-3.5 px-5 rounded-lg text-center font-orbitron text-sm sm:text-base font-bold tracking-wider border flex items-center justify-center gap-3";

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
            <SafeImage src={CDN_ICONS.SAFETY_CAR} alt="Safety Car" className="h-4 sm:h-5 brightness-0 invert object-contain" />
            <span>{FLAG_DISPLAY_LABELS.sc_ending}</span>
          </div>
        );
      case "sc":
        return (
          <div data-testid="flag-banner" className={`${bannerBase} text-[#0A0D12] bg-amber-400 border-amber-300`}>
            <SafeImage src={CDN_ICONS.SAFETY_CAR} alt="Safety Car" className="h-4 sm:h-5 brightness-0 object-contain" />
            <span>{FLAG_DISPLAY_LABELS.sc}</span>
          </div>
        );
      case "yellow":
        return (
          <div data-testid="flag-banner" className={`${bannerBase} text-[#0A0D12] bg-yellow-400 border-yellow-300`}>
            {resolved.label.replace("YELLOW", "KUNING")}
          </div>
        );
      case "formation":
        return (
          <div data-testid="flag-banner" className={`${bannerBase} text-[#0A0D12] bg-slate-200 border-slate-100`}>
            {FLAG_DISPLAY_LABELS.formation}
          </div>
        );
      case "green":
        return (
          <div data-testid="flag-banner" className={`${bannerBase} text-[#0A0D12] bg-emerald-400 border-emerald-300`}>
            {FLAG_DISPLAY_LABELS.green}
          </div>
        );
      case "checkered":
        return (
          <div data-testid="flag-banner" className={`${bannerBase} text-white bg-[#161D29] border-slate-500`}>
            {FLAG_DISPLAY_LABELS.checkered}
          </div>
        );
      default:
        return (
          <div
            data-testid="flag-none"
            className="w-full py-3.5 px-4 rounded-lg bg-[#0E131B] border border-[#1E2736] flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <ShieldCheck className="w-4 h-4 text-slate-500 shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-200 truncate">Lintasan Siaga</p>
                <p className="text-[11px] text-slate-400 truncate">
                  Belum ada bendera aktif di layar siaran
                </p>
              </div>
            </div>
            <span className="text-[11px] font-mono text-slate-500 shrink-0">SIAGA</span>
          </div>
        );
    }
  };

  return (
    <PanelCard
      testId="flag-preview-bar"
      title="Status Lintasan"
      headerRight={
        <span className="text-[11px] text-slate-400">
          {MODE_LABELS[sessionMode] || sessionMode}
        </span>
      }
      className="h-full"
      bodyClassName="justify-between gap-3"
    >
      <div className="flex-1 flex items-center justify-center">
        {isSequenceActive ? (
          <div
            data-testid="start-lights"
            className="w-full flex flex-col items-center justify-center gap-2.5 py-3 px-4 bg-[#0A0D12] rounded-lg border border-[#273244]"
          >
            <div className="flex items-center justify-center gap-3.5">
              {[1, 2, 3, 4, 5].map((lightNum) => (
                <div
                  key={lightNum}
                  data-testid={`light-${lightNum}`}
                  className={`w-6 h-6 rounded-full border transition-colors duration-150 ${
                    activeLightsCount >= lightNum
                      ? "bg-red-600 border-red-400 shadow-[0_0_12px_rgba(239,68,68,0.65)]"
                      : "bg-[#161D29] border-[#273244] opacity-45"
                  }`}
                />
              ))}
            </div>
            <span className="text-[11px] font-mono text-red-400 tracking-wider">
              HITUNG MUNDUR START
            </span>
          </div>
        ) : (
          renderFlagBanner()
        )}
      </div>

      {/* Compact Session Context Footer (eliminates empty dead space) */}
      <div className="flex items-center justify-between gap-3 pt-2.5 border-t border-[#1E2736] text-[11px] text-slate-400 tabular-nums">
        <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
          <MapPin className="w-3.5 h-3.5 text-slate-500 shrink-0" />
          <span className="truncate">{trackName || "Sirkuit belum dimuat"}</span>
        </span>
        <span className="shrink-0 font-mono text-slate-400">
          <strong className="text-slate-200">{driversCount}</strong> Pembalap
        </span>
      </div>
    </PanelCard>
  );
};
