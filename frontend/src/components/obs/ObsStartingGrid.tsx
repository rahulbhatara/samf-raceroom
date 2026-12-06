import React, { useState, useEffect, useMemo } from "react";
import type { GridCarEntry, SponsorBannerData } from "./obsTypes";
import { DRIVER_PLACEHOLDER_URL, getCdnAsset, getTeamLogo } from "../../config/cdn";
import { splitDriverName, toHexAlpha } from "../../utils/formatters";
import { sanitizeImageUrl } from "../../utils/telemetry";

interface ObsStartingGridProps {
  cars: GridCarEntry[];
  sessionTitle?: string;
  sessionTitleImage?: string;
  sponsors?: SponsorBannerData[];
  slideIntervalMs?: number;
  initialSlide?: number;
  onFinish?: () => void;
}

interface GridSlide {
  type: "row" | "sponsor_1_1" | "sponsor_18_5";
  rowNumber?: number;
  cars?: GridCarEntry[];
  sponsor?: SponsorBannerData;
}

const DEFAULT_SPONSORS: SponsorBannerData[] = [
  {
    name: "San Andreas Motorsport Federation",
    headline: "OFFICIAL SANCTIONING BODY",
    logoUrl: getCdnAsset("logo-samf.png"),
    aspectRatio: "1:1",
    subtitle: "San Andreas Motorsport Federation • Sanctioned Event",
  },
  {
    name: "Los Santos News Network",
    headline: "OFFICIAL BROADCAST PARTNER",
    logoUrl: getCdnAsset("logo-lsnn.png"),
    aspectRatio: "18:5",
    subtitle: "LSNN Live Coverage & Official Telemetry",
  },
];

export const ObsStartingGrid: React.FC<ObsStartingGridProps> = React.memo(({
  cars,
  sessionTitle = "STARTING GRID",
  sessionTitleImage = "",
  sponsors = DEFAULT_SPONSORS,
  slideIntervalMs = 10000, // Diperpanjang ke 10 detik agar penonton leluasa melihat 3 mobil
  initialSlide = 0,
  onFinish,
}) => {
  const [cycleIndex, setCycleIndex] = useState(0);

  // Normalize sponsors list from props or default fallback
  const normalizedSponsors = useMemo<SponsorBannerData[]>(() => {
    const raw = sponsors && sponsors.length > 0 ? sponsors : DEFAULT_SPONSORS;
    const activeOnly = raw.filter((s) => s.isActive !== false && (s as any).is_active !== false);
    const candidateList = activeOnly.length > 0 ? activeOnly : raw;
    return candidateList.map((s) => ({
      ...s,
      name: s.name || "OFFICIAL SPONSOR",
      logoUrl: sanitizeImageUrl(s.logoUrl || s.logo_url || ""),
      aspectRatio: (s.aspectRatio || (s as any).aspect_ratio || "18:5") as any,
      headline: s.headline || "",
      subtitle: s.subtitle || "",
    }));
  }, [sponsors]);

  // Construct sequence of slides: Row 1 (P1-P3) -> Row 2 (P4-P6) -> 1 Sponsor (18:5) -> Row 3 -> Row 4 -> Sponsor, dst.
  const slides = useMemo<GridSlide[]>(() => {
    if (!cars || cars.length === 0) return [];

    const sortedCars = [...cars].sort((a, b) => a.position - b.position);
    const result: GridSlide[] = [];
    const sponsors185 = normalizedSponsors.filter((s) => s.aspectRatio === "18:5");
    const sponsorsList = sponsors185.length > 0 ? sponsors185 : normalizedSponsors;

    let rowIndex = 1;
    let sIdx = sponsorsList.length > 0 ? cycleIndex % sponsorsList.length : 0;

    for (let i = 0; i < sortedCars.length; i += 3) {
      const trio = sortedCars.slice(i, i + 3);
      result.push({
        type: "row",
        rowNumber: rowIndex,
        cars: trio,
      });

      const isLastRow = i + 3 >= sortedCars.length;
      // Sponsor muncul setiap 2 baris (setelah Row 2 P4-P6, setelah Row 4, dst.)
      // atau jika grid berakhir pada baris ganjil (misal hanya 1 baris atau 3 baris)
      if (rowIndex % 2 === 0 || isLastRow) {
        if (sponsorsList.length > 0) {
          const chosenSponsor = sponsorsList[sIdx % sponsorsList.length];
          const slideType: GridSlide["type"] =
            chosenSponsor.aspectRatio === "1:1" ? "sponsor_1_1" : "sponsor_18_5";

          result.push({
            type: slideType,
            sponsor: chosenSponsor,
          });
          sIdx++;
        }
      }

      rowIndex++;
    }

    return result;
  }, [cars, normalizedSponsors, cycleIndex]);

  const [currentIndex, setCurrentIndex] = useState(initialSlide);
  const [isExiting, setIsExiting] = useState(false);

  useEffect(() => {
    setIsExiting(false);
    setCurrentIndex(initialSlide);
  }, [initialSlide]);

  useEffect(() => {
    if (slides.length <= 1) return;

    // Transition timing:
    // Exit sequence starts (exitDuration) before the slide finishes
    const exitDuration = Math.min(700, Math.floor(slideIntervalMs * 0.3));
    const displayDuration = Math.max(300, slideIntervalMs - exitDuration);

    let exitTimeout: ReturnType<typeof setTimeout> | null = null;
    let nextSlideTimeout: ReturnType<typeof setTimeout> | null = null;

    exitTimeout = setTimeout(() => {
      setIsExiting(true);

      nextSlideTimeout = setTimeout(() => {
        setIsExiting(false);
        const nextIndex = currentIndex + 1;
        if (nextIndex >= slides.length) {
          setCycleIndex((c) => c + 1);
          setCurrentIndex(0);
          onFinish?.();
        } else {
          setCurrentIndex(nextIndex);
        }
      }, exitDuration);
    }, displayDuration);

    return () => {
      if (exitTimeout) clearTimeout(exitTimeout);
      if (nextSlideTimeout) clearTimeout(nextSlideTimeout);
    };
  }, [currentIndex, slides.length, slideIntervalMs, onFinish]);

  if (slides.length === 0) return null;

  const currentSlide = slides[currentIndex % slides.length];

  return (
    <div
      data-testid="obs-starting-grid"
      className="flex flex-col items-center justify-center select-none text-white pointer-events-none transition-all duration-500 animate-obs-slide-in-right w-full max-w-[1770px] px-6"
      style={{
        fontFamily: "'Formula1 Regular', 'Formula1', 'Barlow', system-ui, sans-serif",
        filter: "drop-shadow(0 24px 64px rgba(0, 0, 0, 0.95))",
      }}
    >
      {/* ─── 1. TOP HEADER STRIP (150% Scale: FIA Official Header) ────── */}
      <div
        className="w-full shrink-0 flex flex-col bg-black/95 border border-white/60 mb-5 overflow-hidden shadow-2xl animate-obs-slide-in-right"
        style={{
          clipPath: "polygon(0 0, 100% 0, 99.2% 100%, 0% 100%)",
        }}
      >
        <div className="flex items-center justify-between px-8 py-3.5">
          <div className="flex items-center gap-4">
            <img
              src={getCdnAsset("logo-samf.png")}
              alt="SAMF"
              className="h-8 object-contain"
              onError={(e) => {
                (e.currentTarget as HTMLElement).style.display = "none";
              }}
            />
            <img
              src={getCdnAsset("logo-lsnn.png")}
              alt="LSNN"
              className="h-8 object-contain"
              onError={(e) => {
                (e.currentTarget as HTMLElement).style.display = "none";
              }}
            />
            <div className="h-6 w-[2px] bg-white/30" />
            {sessionTitleImage ? (
              <span className="flex items-center gap-4 min-w-0">
                <img
                  data-testid="obs-grid-title-image"
                  src={sessionTitleImage}
                  alt={sessionTitle}
                  referrerPolicy="no-referrer"
                  className="h-9 object-contain max-w-[280px]"
                  onError={(e) => {
                    (e.currentTarget as HTMLElement).style.display = "none";
                  }}
                />
                <div className="h-6 w-[2px] bg-white/30" />
                <span className="font-extrabold tracking-widest text-lg uppercase text-white truncate">
                  {sessionTitle}
                </span>
              </span>
            ) : (
              <span className="font-extrabold tracking-widest text-lg uppercase text-white">
                {sessionTitle}
              </span>
            )}
          </div>

          {currentSlide.type === "row" && (
            <div className="flex items-center gap-3">
              <span className="text-sm font-mono text-zinc-400 uppercase tracking-widest">
                GRID FORMATION
              </span>
              <span className="px-3.5 py-1 rounded text-sm font-black bg-white text-black font-mono tabular-nums shadow-sm">
                ROW {currentSlide.rowNumber}
              </span>
            </div>
          )}
        </div>

        {/* Slide Progress Timer Bar */}
        <div className="w-full h-1 bg-white/10 overflow-hidden">
          <div
            key={currentIndex}
            className="h-full bg-gradient-to-r from-red-600 via-amber-400 to-purple-500"
            style={{
              animation: `grid-progress ${slideIntervalMs}ms linear forwards`,
            }}
          />
        </div>
      </div>

      {/* ─── 2. CONTENT AREA (fixed 570px slot = tallest slide, header/dots never shift) ─ */}
      <div className="w-full h-[570px] shrink-0 flex items-center justify-center overflow-hidden">
      {currentSlide.type === "row" && currentSlide.cars && (
        <div
          key={`slide-${currentIndex}`}
          className="grid grid-cols-3 gap-6 w-full overflow-hidden"
        >
          {currentSlide.cars.map((car, cIdx) => {
            const teamColor = car.color || "#e10600";
            const teamLogo = car.teamLogoUrl || getTeamLogo(car.team);

            // Stagger animation: masuk satu-satu (Ease-Out dari kanan ke kiri),
            // keluar satu-satu (Ease-In dari kanan ke kiri)
            const enterDelayMs = cIdx * 140;
            const exitDelayMs = cIdx * 110;

            const cardStyle: React.CSSProperties = isExiting
              ? {
                  animation: `obs-slide-out-left 0.45s cubic-bezier(0.7, 0, 0.84, 0) ${exitDelayMs}ms both`,
                }
              : {
                  animation: `obs-slide-in-right 0.55s cubic-bezier(0.16, 1, 0.3, 1) ${enterDelayMs}ms both`,
                };

            return (
              <div
                key={car.number}
                data-testid={`grid-car-${car.number}`}
                style={cardStyle}
                className="flex flex-col bg-black/30 backdrop-blur-xs border border-white/60 overflow-hidden shadow-2xl rounded-sm transition-transform duration-300 will-change-transform"
              >
                {/* Car Header: Position & Team Banner */}
                <div
                  className="flex items-center justify-between gap-3 px-5 py-3 border-b border-white/30"
                  style={{
                    backgroundColor: "rgba(20, 24, 33, 0.98)",
                    borderLeft: `8px solid ${teamColor}`,
                  }}
                >
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-2xl font-black font-mono tabular-nums tracking-tight text-white">
                      P{car.position}
                    </span>
                    <span
                      className="px-2.5 py-1 rounded text-sm font-black text-white font-mono tabular-nums shadow-xs"
                      style={{ backgroundColor: teamColor }}
                    >
                      #{car.number}
                    </span>
                    {car.carClass && (
                      <span className="px-2 py-0.5 text-xs font-mono font-bold tracking-widest bg-white/10 text-zinc-300 rounded">
                        {car.carClass}
                      </span>
                    )}
                  </div>

                  {/* Team Logo & Name */}
                  <div className="flex items-center justify-end gap-2.5 min-w-0 flex-1">
                    {teamLogo && (
                      <img
                        src={teamLogo}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="h-6 max-w-[56px] object-contain filter drop-shadow-xs shrink-0"
                        onError={(e) => {
                          (e.currentTarget as HTMLElement).style.display = "none";
                        }}
                      />
                    )}
                    <span className="text-sm font-bold uppercase tracking-wide text-zinc-200 truncate max-w-[320px]">
                      {car.team}
                    </span>
                  </div>
                </div>

                {/* Driver Section: Multi-Driver Cascade (WEC Mode) or Single Driver */}
                {car.drivers && car.drivers.length > 1 ? (
                  /* ── Multi-driver: foto transparan full-bleed, tint warna tim subtle di level row ── */
                  <div
                    data-testid={`grid-row-tint-${car.number}`}
                    className="relative p-5 min-h-[400px] flex flex-col items-center justify-center gap-5 overflow-hidden"
                    style={{
                      background: `linear-gradient(to top, ${toHexAlpha(teamColor, "33")}, transparent 75%)`,
                    }}
                  >
                    {/* Photo cascade: D1 kiri-bawah → D2 tengah → D3 kanan-atas */}
                    <div
                      className="relative shrink-0"
                      style={{
                        width:
                          car.drivers.length === 3
                            ? "440px"
                            : "310px",
                        height:
                          car.drivers.length === 3 ? "272px" : "256px",
                      }}
                    >
                      {car.drivers.map((driver, dIdx) => {
                        const photo = driver.photoUrl || DRIVER_PLACEHOLDER_URL;
                        const total = car.drivers.length;
                        const stepX = 130;
                        const stepY = 16;
                        const topOffset = (total - 1 - dIdx) * stepY;
                        const leftOffset = dIdx * stepX;

                        return (
                          <div
                            key={dIdx}
                            className="absolute w-[180px] aspect-[3/4] rounded-xl overflow-hidden bg-transparent"
                            style={{
                              zIndex: 30 - dIdx * 10,
                              left: `${leftOffset}px`,
                              top: `${topOffset}px`,
                              filter: "drop-shadow(0 14px 28px rgba(0, 0, 0, 0.8))",
                            }}
                          >
                            <img
                              src={photo}
                              alt={driver.name}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-contain filter drop-shadow-md"
                              onError={(e) => {
                                if (e.currentTarget.src !== DRIVER_PLACEHOLDER_URL) {
                                  e.currentTarget.src = DRIVER_PLACEHOLDER_URL;
                                }
                              }}
                            />
                          </div>
                        );
                      })}
                    </div>

                    {/* Names: sejajar lurus rata tengah, urutan kiri→kanan = D1→D2→D3 */}
                    <div
                      className={`grid gap-4 w-full max-w-[480px] ${
                        car.drivers.length === 3 ? "grid-cols-3" : "grid-cols-2"
                      }`}
                    >
                      {car.drivers.map((driver, dIdx) => {
                        const names = splitDriverName(driver.name);
                        return (
                          <div
                            key={dIdx}
                            className="flex flex-col items-center min-w-0 text-center"
                          >
                            {names.firstName && (
                              <span
                                className="text-sm font-bold text-zinc-200 leading-none truncate max-w-full"
                                style={{
                                  textShadow: "0 2px 6px rgba(0, 0, 0, 0.95)",
                                }}
                              >
                                {names.firstName}
                              </span>
                            )}
                            <span
                              className="text-xl font-black uppercase text-white tracking-wider leading-tight truncate max-w-full mt-1.5"
                              style={{
                                textShadow:
                                  "0 2px 10px rgba(0, 0, 0, 0.95), 0 4px 20px rgba(0, 0, 0, 0.9)",
                              }}
                            >
                              {names.lastName || driver.name}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : car.drivers && car.drivers.length === 1 ? (
                  /* ── Single Driver (Sprint): foto transparan, tint warna tim subtle di level row ── */
                  <div
                    data-testid={`grid-row-tint-${car.number}`}
                    className="relative p-5 flex items-center justify-center gap-8 min-h-[400px]"
                    style={{
                      background: `linear-gradient(to top, ${toHexAlpha(teamColor, "33")}, transparent 75%)`,
                    }}
                  >
                    <div
                      className="w-[180px] aspect-[3/4] rounded-xl overflow-hidden bg-transparent shrink-0"
                      style={{
                        filter: "drop-shadow(0 14px 28px rgba(0, 0, 0, 0.8))",
                      }}
                    >
                      <img
                        src={car.drivers[0].photoUrl || DRIVER_PLACEHOLDER_URL}
                        alt={car.drivers[0].name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-contain filter drop-shadow-md"
                        onError={(e) => {
                          if (e.currentTarget.src !== DRIVER_PLACEHOLDER_URL) {
                            e.currentTarget.src = DRIVER_PLACEHOLDER_URL;
                          }
                        }}
                      />
                    </div>
                    <div className="flex flex-col justify-center min-w-0">
                      {splitDriverName(car.drivers[0].name).firstName && (
                        <span
                          className="text-xl font-bold text-zinc-100 tracking-wider leading-none truncate"
                          style={{
                            textShadow: "0 2px 8px rgba(0, 0, 0, 0.95)",
                          }}
                        >
                          {splitDriverName(car.drivers[0].name).firstName}
                        </span>
                      )}
                      <span
                        className="text-5xl font-black uppercase tracking-wider leading-none text-white mt-2 truncate"
                        style={{
                          textShadow:
                            "0 4px 16px rgba(0, 0, 0, 0.95), 0 8px 32px rgba(0, 0, 0, 0.9)",
                        }}
                      >
                        {splitDriverName(car.drivers[0].name).lastName || car.drivers[0].name}
                      </span>
                      <div className="flex items-center gap-2.5 mt-3.5">
                        <span
                          className="w-3.5 h-3.5 rounded-full shrink-0 shadow-sm"
                          style={{
                            backgroundColor: teamColor,
                            boxShadow: `0 0 10px ${teamColor}`,
                          }}
                        />
                        <span
                          className="text-base font-mono font-bold text-zinc-300 uppercase tracking-wider truncate"
                          style={{
                            textShadow: "0 2px 6px rgba(0, 0, 0, 0.95)",
                          }}
                        >
                          {car.team}
                        </span>
                      </div>
                    </div>
                  </div>
                ) : (
                  /* ── Fallback Placeholder ── */
                  <div
                    data-testid={`grid-row-tint-${car.number}`}
                    className="relative p-5 flex flex-col items-center justify-center min-h-[400px]"
                    style={{
                      background: `linear-gradient(to top, ${toHexAlpha(teamColor, "33")}, transparent 75%)`,
                    }}
                  >
                    <div className="w-[180px] aspect-[3/4] rounded-xl overflow-hidden bg-transparent mb-3">
                      <img
                        src={DRIVER_PLACEHOLDER_URL}
                        alt="Driver"
                        className="w-full h-full object-contain filter drop-shadow-md"
                      />
                    </div>
                    <span className="text-base font-black uppercase text-zinc-300">
                      CAR #{car.number}
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* ─── 3. SPONSOR TRANSITION (1:1 Square Banner - 150% Scale) ─── */}
      {currentSlide.type === "sponsor_1_1" && currentSlide.sponsor && (
        <div
          key={`sponsor-1-1-${currentIndex}`}
          data-testid="obs-sponsor-1-1"
          className="flex flex-col items-center justify-center p-12 bg-black/95 border-2 border-white/80 shadow-2xl will-change-transform"
          style={{
            width: "570px",
            height: "570px",
            animation: isExiting
              ? "obs-slide-out-left 0.5s cubic-bezier(0.7, 0, 0.84, 0) both"
              : "obs-slide-in-right 0.6s cubic-bezier(0.16, 1, 0.3, 1) both",
          }}
        >
          {currentSlide.sponsor.headline && (
            <span className="text-sm font-mono font-bold tracking-widest uppercase text-zinc-400 mb-4">
              {currentSlide.sponsor.headline}
            </span>
          )}

          {/* 1:1 Aspect Ratio Logo Frame */}
          <div className="relative w-64 h-64 flex items-center justify-center p-5 bg-white/5 border border-white/20 rounded-xl mb-5">
            {currentSlide.sponsor.logoUrl ? (
              <img
                src={currentSlide.sponsor.logoUrl}
                alt={currentSlide.sponsor.name}
                referrerPolicy="no-referrer"
                className="max-w-full max-h-full object-contain filter drop-shadow-md"
                onError={(e) => {
                  (e.currentTarget as HTMLElement).style.display = "none";
                }}
              />
            ) : (
              <span className="text-lg font-mono font-bold text-zinc-400 uppercase tracking-widest text-center">
                {currentSlide.sponsor.name}
              </span>
            )}
          </div>

          <span className="text-2xl font-black uppercase tracking-wider text-center text-white">
            {currentSlide.sponsor.name}
          </span>
          {currentSlide.sponsor.subtitle && (
            <span className="text-sm text-zinc-400 font-mono tracking-wider mt-2 text-center">
              {currentSlide.sponsor.subtitle}
            </span>
          )}
        </div>
      )}

      {/* ─── 4. SPONSOR TRANSITION (18:5 Widescreen Banner - Clean Borderless) ─ */}
      {currentSlide.type === "sponsor_18_5" && currentSlide.sponsor && (
        <div
          key={`sponsor-18-5-${currentIndex}`}
          data-testid="obs-sponsor-18-5"
          className="flex items-center justify-center w-full max-w-[1728px] overflow-hidden relative will-change-transform"
          style={{
            aspectRatio: "18 / 5",
            maxHeight: "480px",
            background: "transparent",
            backgroundColor: "transparent",
            border: "none",
            outline: "none",
            animation: isExiting
              ? "obs-slide-out-left 0.5s cubic-bezier(0.7, 0, 0.84, 0) both"
              : "obs-slide-in-right 0.6s cubic-bezier(0.16, 1, 0.3, 1) both",
          }}
        >
          {currentSlide.sponsor.logoUrl ? (
            <img
              src={currentSlide.sponsor.logoUrl}
              alt={currentSlide.sponsor.name}
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain filter drop-shadow-[0_20px_50px_rgba(0,0,0,0.9)]"
              onError={(e) => {
                (e.currentTarget as HTMLElement).style.display = "none";
              }}
            />
          ) : (
            <div className="px-10 py-6 rounded-xl bg-black/90 border border-white/30 text-center">
              <div className="text-3xl font-black uppercase tracking-widest text-white">
                {currentSlide.sponsor.name}
              </div>
              {currentSlide.sponsor.subtitle && (
                <div className="text-sm font-mono text-zinc-400 mt-1">
                  {currentSlide.sponsor.subtitle}
                </div>
              )}
            </div>
          )}

          {/* Accessible text for screen readers & metadata */}
          <div className="sr-only">
            {currentSlide.sponsor.headline && <span>{currentSlide.sponsor.headline}</span>}
            {currentSlide.sponsor.name && <span>{currentSlide.sponsor.name}</span>}
            {currentSlide.sponsor.subtitle && <span>{currentSlide.sponsor.subtitle}</span>}
          </div>
        </div>
      )}
      </div>

      {/* ─── 5. SLIDE NAVIGATION INDICATORS (fixed slot so header/content never shift) ─ */}
      <div className="mt-6 h-[28px] shrink-0 flex items-center justify-center">
      {slides.length > 1 && (
        <div className="flex items-center gap-3 px-5 py-2 rounded-full bg-black/80 border border-white/20">
          {slides.map((_, idx) => (
            <div
              key={idx}
              className={`h-2 rounded-full transition-all duration-300 ${
                idx === currentIndex % slides.length
                  ? "w-10 bg-white shadow-xs"
                  : "w-2.5 bg-white/30"
              }`}
            />
          ))}
        </div>
      )}
      </div>
    </div>
  );
});

ObsStartingGrid.displayName = "ObsStartingGrid";
