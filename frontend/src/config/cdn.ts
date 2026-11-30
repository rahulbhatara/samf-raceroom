import { sanitizeImageUrl } from "../utils/telemetry";

/**
 * Central Local Asset Configuration served under /static/assets
 */

export const CDN_BASE_URL = "/static/assets";

/**
 * Returns local static asset URL for a file in static/assets.
 */
export const getCdnAsset = (filename: string): string => {
  if (!filename) return "";
  if (filename.startsWith("http://") || filename.startsWith("https://")) {
    return filename;
  }
  const cleanName = filename.startsWith("/") ? filename.slice(1) : filename;
  return `${CDN_BASE_URL}/${encodeURIComponent(cleanName)}`;
};

/**
 * Scoreboard & Race Control Icons in static/assets
 */
export const CDN_ICONS = {
  SAFETY_CAR: getCdnAsset("safety-car.svg"),
  DEFAULT_LOGO: getCdnAsset("logo-samc.png"),
};

/**
 * Official fallback driver avatar placeholder
 */
export const DRIVER_PLACEHOLDER_URL = getCdnAsset("driver-placeholder.png");

/**
 * Resolves a team logo URL with priority:
 * 1. Valid customLogoUrl (stored link in Database)
 * 2. Local fallback DEFAULT_LOGO
 */
export const getTeamLogo = (_teamName?: string | null, customLogoUrl?: string | null): string => {
  const trimmed = customLogoUrl?.trim();
  if (trimmed && !trimmed.startsWith("/static/team/")) {
    const safe = sanitizeImageUrl(trimmed);
    if (safe) return safe;
  }

  return CDN_ICONS.DEFAULT_LOGO;
};
