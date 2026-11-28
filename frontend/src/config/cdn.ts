/**
 * Central CDN Configuration for jsDelivr assets hosted on rahulbhatara/samcjgv-tools
 */

export const CDN_BASE_URL =
  (typeof import.meta !== "undefined" && import.meta.env?.VITE_CDN_BASE_URL) ||
  "https://cdn.jsdelivr.net/gh/rahulbhatara/samcjgv-tools@main/assets";

/**
 * Returns full direct CDN URL for a file in the assets folder.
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
 * Scoreboard & Race Control Icons on jsDelivr CDN
 */
export const CDN_ICONS = {
  SAFETY_CAR: getCdnAsset("safety_car.svg"),
  DEFAULT_LOGO: getCdnAsset("logo_samc.png"),
};

/**
 * Official fallback driver avatar placeholder
 */
export const DRIVER_PLACEHOLDER_URL =
  "https://cdn.jsdelivr.net/gh/rahulbhatara/samcjgv-tools@main/assets/driver_placeholder2.png";

/**
 * Predefined official team logos hosted on CDN
 */
export const PREDEFINED_TEAM_LOGOS: Record<string, string> = {
  "Harmony Autoworks": getCdnAsset("Harmony Autoworks.png"),
  "Lumièrre Squadra Corse": getCdnAsset("Lumièrre Squadra Corse.png"),
  "Sonnard Racing Team": getCdnAsset("Sonnard Racing Team.png"),
  "Sonnard Auto Group": getCdnAsset("Sonnard Racing Team.png"),
  "Sonnard": getCdnAsset("Sonnard Racing Team.png"),
  "Agro Veloza": getCdnAsset("Agro Veloza.png"),
  "STOC Racing Team": getCdnAsset("STOC Racing Team.png"),
  "Elysium-J Rushter Team": getCdnAsset("Elysium-J Rushter Team.png"),
  "SAMF": getCdnAsset("SAMF.png"),
  "SAMF Putih": getCdnAsset("SAMF.png"),
  "LSNN": getCdnAsset("logo_lsnn3.png"),
};

/**
 * Resolves a team logo URL with priority:
 * 1. customLogoUrl (from Database / Team item)
 * 2. Predefined team logo dictionary
 * 3. CDN asset named `<cleanTeamName>.png`
 * 4. Fallback to DEFAULT_LOGO
 */
export const getTeamLogo = (teamName?: string | null, customLogoUrl?: string | null): string => {
  if (customLogoUrl && customLogoUrl.trim() && customLogoUrl !== "/static/team/logo_samc.png") {
    if (customLogoUrl.startsWith("http://") || customLogoUrl.startsWith("https://")) {
      return customLogoUrl;
    }
    if (customLogoUrl.startsWith("/static/team/")) {
      const filename = customLogoUrl.replace("/static/team/", "");
      return getCdnAsset(filename);
    }
    return customLogoUrl;
  }

  if (teamName) {
    const cleanName = teamName.replace(/\[.*?\]/, "").trim();
    if (PREDEFINED_TEAM_LOGOS[cleanName]) {
      return PREDEFINED_TEAM_LOGOS[cleanName];
    }
    return getCdnAsset(`${cleanName}.png`);
  }

  return CDN_ICONS.DEFAULT_LOGO;
};
