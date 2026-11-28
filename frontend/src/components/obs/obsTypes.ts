/** Central OBS broadcast overlay types (single source of truth).
 * Fia* legacy components were removed; Obs* components + director share these.
 */

export interface TowerDriverEntry {
  number: number;
  name: string;
  shortName?: string;
  team: string;
  teamLogoUrl?: string;
  color: string;
  photoUrl?: string;
  position: number;
  gap: number; // gap to leader (seconds)
  interval: number; // gap to car ahead (seconds)
  lastLap: number;
  bestLap: number | null;
  isFastestLap?: boolean;
  inPit: boolean;
  posChange: number; // e.g. +2, -1, 0
  carClass?: string;
}

export interface BattleDriver {
  number: number;
  name: string;
  firstName?: string;
  lastName?: string;
  team: string;
  teamLogoUrl?: string;
  color: string;
  speed: number;
  gap: number;
  carClass?: string;
  classPosition?: number;
}

export interface PitStopData {
  number: number;
  driverName: string;
  team: string;
  color: string;
  carClass?: string;
  startTime: number;
  isCompleted?: boolean;
  completedDuration?: number;
}

export interface DriverSwapData {
  number: number;
  team: string;
  color: string;
  carClass?: string;
  outDriver: string;
  inDriver: string;
  timestamp: number;
}

export interface FastestLapPopupData {
  number: number;
  driverName: string;
  lapTime: string;
  carClass?: string;
  isClassBest?: boolean;
}

export interface CarPosRow {
  number: number;
  x: number;
  y: number;
  d_race_m: number;
  speed: number;
  rpm: number;
  gear: number;
  in_pit: number;
  sector: number;
}

export interface DirectorParams {
  unit: "km/h" | "mph";
  focus: number | null;
  showTelemetry: boolean;
  showBanners: boolean;
  showBattle: boolean;
  showTower?: boolean;
  showGrid?: boolean;
  sound: boolean;
  cleanFeed: boolean;
}

export interface PitCardData {
  number: number;
  driverName: string;
  lastName: string;
  team: string;
  teamLogoUrl?: string;
  color: string;
  carClass?: string;
  startTime: number;
  isCompleted: boolean;
  completedDuration?: number;
}

export interface LowerThirdEventData {
  number: number;
  firstName: string;
  lastName: string;
  team: string;
  teamLogoUrl?: string;
  color: string;
  carClass?: string;
  eventTag: "NEW RACE LEADER" | "FASTEST LAP" | "DRIVER CHANGE" | "PIT EXIT";
  subtext?: string;
}

export interface StewardsBannerData {
  type: "investigation" | "penalty" | "flag" | "hazard";
  title: string;
  subtext: string;
  badgeType: "investigation" | "penalty" | "flag" | "hazard";
  badgeColor?: string;
  badgeSymbol?: string;
  countdownSeconds?: number;
  incidentSector?: number;
}

export interface GridDriver {
  name: string;
  firstName?: string;
  lastName?: string;
  photoUrl?: string;
}

export interface GridCarEntry {
  number: number;
  position: number;
  team: string;
  teamLogoUrl?: string;
  color: string;
  carClass?: string;
  drivers: GridDriver[];
}

export interface SponsorBannerData {
  id?: number;
  name: string;
  logoUrl?: string;
  logo_url?: string;
  aspectRatio?: "1:1" | "18:5" | string;
  aspect_ratio?: string;
  headline?: string;
  subtitle?: string;
  displayOrder?: number;
  display_order?: number;
  isActive?: boolean;
  is_active?: boolean;
}

export interface StartingGridData {
  sessionTitle?: string;
  sessionTitleImage?: string;
  cars: GridCarEntry[];
  sponsors?: SponsorBannerData[];
}
