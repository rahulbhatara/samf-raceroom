import type { BoundingBox } from "../types/track";
export { getClassPriority, getClassColor, getClassBadge } from "../constants/classes";

/**
 * Extracts a 3-letter F1-style driver code (e.g., "HAM", "VER", "ALB").
 */
export function formatF1Name(fullName: string): string {
  if (!fullName) return "";
  const sanitized = fullName.replace(/\[.*?\]|\(.*?\)|<.*?>|\{.*?\}/g, " ").trim();
  const parts = sanitized.split(/[\s_]+/).filter(Boolean);
  const lastName = parts.length > 0 ? parts[parts.length - 1] : fullName;
  const cleanName = lastName.replace(/[^a-zA-Z]/g, "").toUpperCase();
  return cleanName.substring(0, 3);
}

/**
 * Splits a full driver name into first name and uppercase last name.
 * E.g., "[LSNN] Carlos Webster" -> { firstName: "Carlos", lastName: "WEBSTER" }
 */
export function splitDriverName(fullName?: string | null): { firstName: string; lastName: string } {
  if (!fullName) return { firstName: "", lastName: "" };
  const sanitized = fullName.replace(/\[.*?\]|\(.*?\)|<.*?>|\{.*?\}/g, " ").trim();
  const parts = sanitized.split(/[\s_]+/).filter(Boolean);
  if (parts.length === 0) return { firstName: "", lastName: fullName.trim() };
  if (parts.length === 1) return { firstName: "", lastName: parts[0].toUpperCase() };
  const lastName = parts.pop()!.toUpperCase();
  const firstName = parts.join(" ");
  return { firstName, lastName };
}

/**
 * Safely appends an alpha channel hex to a 3- or 6-digit hex color string.
 * E.g., toHexAlpha("#FFF", "33") -> "#FFFFFF33", toHexAlpha("#c00000", "44") -> "#c0000044"
 */
export function toHexAlpha(color: string, alphaHex: string): string {
  if (!color || typeof color !== "string") return color;
  const trimmed = color.trim();
  if (!trimmed.startsWith("#")) return trimmed;
  const clean = trimmed.replace("#", "");
  const expanded = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean;
  if (expanded.length === 6) return `#${expanded}${alphaHex}`;
  return trimmed;
}

/**
 * Normalizes a driver name or identifier to a consistent canonical lookup key.
 */
export function normalizeDriverKey(identifier: string | number | null | undefined): string {
  if (identifier == null) return "";
  const s = String(identifier).trim().toLowerCase();
  return s.replace(/\[.*?\]|\(.*?\)|<.*?>|\{.*?\}/g, "").replace(/[\s_-]+/g, " ").trim();
}

/**
 * Formats seconds into standard lap time: M:SS.mmm (e.g. "1:23.456") or "—" if invalid.
 */
export function formatLapTime(secs?: number | null, _mode = "race"): string {
  if (secs === null || secs === undefined || secs === Infinity || secs <= 0 || isNaN(secs)) {
    return "—";
  }
  let m = Math.floor(secs / 60);
  let s = secs % 60;
  if (s >= 59.9995) {
    m += 1;
    s = 0;
  }
  return `${m}:${s.toFixed(3).padStart(6, "0")}`;
}

/**
 * Formats cockpit HUD lap times (M:SS.mmm or SS.mmm, with "--:--.---" fallback).
 */
export function formatHudLapTime(secs?: number | null): string {
  if (!secs || secs <= 0 || isNaN(secs)) return "--:--.---";
  let mins = Math.floor(secs / 60);
  let s = secs % 60;
  if (s >= 59.9995) {
    mins += 1;
    s = 0;
  }
  if (mins > 0) {
    return `${mins}:${s < 10 ? "0" : ""}${s.toFixed(3)}`;
  }
  return s.toFixed(3);
}

/**
 * Formats seconds into MM:SS or HH:MM:SS.
 */
export function formatTime(secs?: number | null, forceHours = false): string {
  if (secs === null || secs === undefined || secs <= 0 || isNaN(secs)) {
    return forceHours ? "00:00:00" : "00:00";
  }
  const s = Math.floor(secs % 60);

  if (forceHours) {
    const h = Math.floor(secs / 3600);
    const m = Math.floor((secs % 3600) / 60);
    return `${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  }

  const totalMinutes = Math.floor(secs / 60);
  return `${totalMinutes.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
}

/**
 * Formats broadcast gap string (+X.XXXs, +M:SS.XXX, LEADER, PIT, etc.)
 */
export function formatBroadcastGap(
  gapSeconds: number,
  isLeader: boolean,
  inPit = false
): string {
  if (inPit) return "PIT";
  if (isLeader) return "LEADER";
  if (gapSeconds <= 0 || isNaN(gapSeconds)) return "--.---";
  if (gapSeconds >= 60) {
    const mins = Math.floor(gapSeconds / 60);
    const secs = gapSeconds % 60;
    return `+${mins}:${secs.toFixed(3).padStart(6, "0")}`;
  }
  return `+${gapSeconds.toFixed(3)}`;
}

/**
 * Simple string hash code generator for deterministic color assignment.
 */
export function hashCode(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) - hash) + str.charCodeAt(i);
    hash |= 0;
  }
  return hash;
}

/**
 * Derives a team or HSL driver color based on their name.
 */
export function getDriverColor(name: string, teamColor?: string): string {
  if (teamColor && teamColor.trim().length > 0) {
    return teamColor;
  }
  const hash = hashCode(name);
  return `hsl(${Math.abs(hash) % 360}, 70%, 55%)`;
}

/**
 * Projects 2D world coordinates to SVG canvas coordinates.
 */
export function worldToSvg(
  wx: number,
  wy: number,
  bb: BoundingBox,
  mapW = 220,
  mapH = 220
): { x: number; y: number } {
  const rangeX = bb.max_x - bb.min_x || 1;
  const rangeY = bb.max_y - bb.min_y || 1;
  const scale = Math.min(mapW / rangeX, mapH / rangeY);
  const offX = (mapW - rangeX * scale) / 2;
  const offY = (mapH - rangeY * scale) / 2;

  return {
    x: offX + (wx - bb.min_x) * scale,
    y: offY + (bb.max_y - wy) * scale,
  };
}
