import React, { useEffect, useRef, useState } from "react";
import type { StewardsBannerData } from "./obsTypes";
import { getCdnAsset } from "../../config/cdn";
import { useStartLightsCountdown } from "../../hooks/useStartLightsCountdown";

interface ObsRaceControlBannerProps {
  bannerData?: StewardsBannerData | null;
  seqStartTime?: number;
  sound?: boolean;
}

export const ObsRaceControlBanner: React.FC<ObsRaceControlBannerProps> = React.memo(({
  bannerData,
  seqStartTime = 0,
  sound = false,
}) => {
  const isStartLights = seqStartTime > 0;
  const lightsCount = useStartLightsCountdown(isStartLights, seqStartTime);

  // Track lights out state
  const [lightsOut, setLightsOut] = useState(false);
  const hadFiveLightsRef = useRef(false);
  const audioContextRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    return () => {
      if (audioContextRef.current) {
        audioContextRef.current.close().catch(() => {});
        audioContextRef.current = null;
      }
    };
  }, []);

  // Play audio beep helper (Web Audio API). Opt-in via ?sound=1 only.
  const playTone = React.useCallback((freq: number, duration: number) => {
    if (!sound) return;
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      if (!audioContextRef.current) {
        audioContextRef.current = new AudioCtx();
      }
      const ctx = audioContextRef.current;
      if (ctx.state === "suspended") {
        ctx.resume();
      }
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      gain.gain.setValueAtTime(0.12, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + duration);
    } catch {
      // Ignore audio failure
    }
  }, [sound]);

  // Beeps on light increment (opt-in via ?sound=1)
  const lastLightRef = useRef(0);
  useEffect(() => {
    if (sound && lightsCount > lastLightRef.current && lightsCount > 0 && lightsCount <= 5) {
      playTone(440, 0.15);
    }
    lastLightRef.current = lightsCount;

    if (lightsCount === 5) {
      hadFiveLightsRef.current = true;
    }
  }, [lightsCount, sound, playTone]);

  // Handle Lights Out
  useEffect(() => {
    if (!isStartLights && hadFiveLightsRef.current && !lightsOut) {
      setLightsOut(true);
      if (sound) playTone(880, 0.35);
      const timer = setTimeout(() => {
        setLightsOut(false);
        hadFiveLightsRef.current = false;
      }, 1600);
      return () => clearTimeout(timer);
    } else if (!isStartLights && !lightsOut) {
      hadFiveLightsRef.current = false;
    }
  }, [isStartLights, lightsOut, sound, playTone]);

  const samfLogoUrl = getCdnAsset("logo-samf.png");

  // 1. Render Start Lights Gantry when sequence active or during lights out
  if ((isStartLights && lightsCount > 0) || lightsOut) {
    return (
      <div
        data-testid="obs-start-lights-gantry"
        className="flex flex-col items-center select-none text-white pointer-events-none transition-all duration-200 animate-slide-up"
        style={{
          filter: "drop-shadow(0 14px 32px rgba(0, 0, 0, 0.95))",
        }}
      >
        {/* F1 5-Red-Light Gantry Container */}
        <div className="flex items-center gap-3 px-6 py-3.5 bg-black/95 border-2 border-white/60 rounded-xl shadow-2xl">
          {Array.from({ length: 5 }).map((_, idx) => {
            const isLit = !lightsOut && idx < lightsCount;
            return (
              <div
                key={idx}
                className="flex flex-col items-center gap-1.5 p-1.5 bg-zinc-950 rounded-lg border border-zinc-800"
              >
                {/* Top LED */}
                <div
                  className={`w-7 h-7 rounded-full transition-all duration-100 ${
                    isLit
                      ? "bg-red-600 shadow-[0_0_24px_#ef4444] border-2 border-white scale-105"
                      : "bg-red-950/30 border border-zinc-800"
                  }`}
                />
                {/* Bottom LED */}
                <div
                  className={`w-7 h-7 rounded-full transition-all duration-100 ${
                    isLit
                      ? "bg-red-600 shadow-[0_0_24px_#ef4444] border-2 border-white scale-105"
                      : "bg-red-950/30 border border-zinc-800"
                  }`}
                />
              </div>
            );
          })}
        </div>

        {/* Status text badge below gantry */}
        <div
          className={`mt-2 px-4 py-1 rounded border text-xs font-black tracking-widest uppercase ${
            lightsOut
              ? "bg-emerald-600 border-emerald-400 text-white animate-pulse"
              : "bg-black/90 border-white/30 text-zinc-300"
          }`}
        >
          {lightsOut ? "LIGHTS OUT & AWAY WE GO!" : "STARTING SEQUENCE"}
        </div>
      </div>
    );
  }

  // 2. Render Slide 4 & 5 Official Stewards & Race Control Banner
  if (!bannerData) return null;

  const isYellowBadge = bannerData.badgeColor === "#ffff00" || bannerData.badgeType === "investigation";
  const badgeBg = bannerData.badgeColor || (isYellowBadge ? "#ffff00" : "#FF0600");
  const badgeTextColor = isYellowBadge ? "#000000" : "#ffffff";

  return (
    <div
      data-testid="obs-race-control-banner"
      className="flex items-stretch select-none text-white pointer-events-none transition-all duration-300 animate-obs-slide-in-right"
      style={{
        width: "752px",
        height: "72px",
        backgroundColor: "#193160",
        border: "1.5px solid #ffffff",
        filter: "drop-shadow(0 12px 28px rgba(0, 0, 0, 0.85))",
      }}
    >
      {/* ─── 1. Left: SAMF Logo Box (Slide 4 & 5: 56px width) ──────── */}
      <div className="w-[64px] shrink-0 flex items-center justify-center p-2 bg-[#14264c] border-r border-white/40">
        <img
          src={samfLogoUrl}
          alt="SAMF"
          className="w-10 h-10 object-contain drop-shadow"
          onError={(e) => {
            (e.currentTarget as HTMLElement).style.display = "none";
          }}
        />
      </div>

      {/* ─── 2. Middle: Official Text (2 Lines in BankGothic style) ─── */}
      <div className="flex-1 px-4 py-1.5 flex flex-col justify-center overflow-hidden">
        {/* Title */}
        <div className="flex items-center gap-2">
          <span className="font-mono text-base font-black tracking-wider uppercase text-white truncate leading-tight">
            {bannerData.title}
          </span>
          {bannerData.countdownSeconds !== undefined && (
            <span
              data-testid="banner-countdown"
              className="px-2 py-0.5 text-xs font-mono font-black tabular-nums rounded bg-amber-400 text-black tracking-wider animate-pulse shadow-sm shrink-0"
            >
              00:{String(Math.ceil(bannerData.countdownSeconds)).padStart(2, "0")}s
            </span>
          )}
        </div>
        {/* Subtext */}
        <span className="text-xs font-medium text-zinc-200 tracking-wide truncate mt-0.5">
          {bannerData.subtext}
        </span>
      </div>

      {/* ─── 3. Right: Warning Badge Box (Slide 4 & 5: 59px width) ─── */}
      <div
        className="w-[59px] shrink-0 flex items-center justify-center font-mono font-black text-4xl border-l border-white shadow-inner"
        style={{
          backgroundColor: badgeBg,
          color: badgeTextColor,
        }}
      >
        {bannerData.badgeSymbol ||
          (bannerData.badgeType === "hazard"
            ? "⚠"
            : bannerData.badgeType === "flag"
              ? "⚑"
              : "!")}
      </div>
    </div>
  );
});

ObsRaceControlBanner.displayName = "ObsRaceControlBanner";

