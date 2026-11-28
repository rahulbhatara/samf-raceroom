export type RaceFlagType =
  | "none"
  | "green"
  | "yellow"
  | "sc"
  | "sc_ending"
  | "red"
  | "checkered"
  | "formation"
  | "blue"
  | "black";

export interface FlagsState {
  green: boolean;
  yellow_flag: boolean;
  sector_1: boolean;
  sector_2: boolean;
  sector_3: boolean;
  red_flag: boolean;
  safety_car: boolean;
  sc_ending: boolean;
  formation_lap: boolean;
  chequered?: boolean;
  checkered_flag?: boolean;
}

export interface FlagEvents {
  safety_car_end_time: number;
  green_flag_end_time: number;
  sequence_start_time: number;
}

export interface PenaltyLog {
  infringement: string;
  seconds: number;
  timestamp: number;
}

export interface DriverState {
  number: number;
  name: string;
  team: string;
  color: string;
  grid_position: number;
  photo_url?: string;
  total_penalty_seconds: number;
  penalty_log: PenaltyLog[];
  blue_flag: boolean;
  black_flag: boolean;
  give_back_warning: boolean;
  give_back_timestamp?: number;
  give_back_target_number?: number;
  give_back_remaining_seconds?: number;
}

export interface ActivePenalty {
  driver_id?: number;
  driver_name: string;
  number: number;
  infringement: string;
  penalty_type: string;
  timestamp: number;
}

export interface YellowAlert {
  sector: number | string;
  reason: "collision" | "engine_off" | string;
  driver_id: number;
  driver_name: string;
  timestamp: number;
}

export interface ScoreboardItem {
  car_number: number;
  position: number;
  name: string;
  team?: string;
  color?: string;
  delta: number;
  interval: number;
  current_lap: number;
  best_lap?: number | null;
  is_in_pit?: boolean;
  has_penalty?: boolean;
}

export interface DriverLapTiming {
  driver_id: number;
  driver_name: string;
  current_lap_time: number;
  last_lap_time: number;
  best_lap: number | null;
  lap_count: number;
  is_fastest_overall: boolean;
}

export interface QualifyingState {
  phase: "session" | "return_to_pit" | "ended" | string;
  display_time: number;
  session_best?: number | null;
}

export interface RaceDataPayload {
  flags: FlagsState;
  flag_events: FlagEvents;
  drivers: DriverState[];
  online_users: number[];
  online_admins: string[];
  race_state?: "PreRace" | "Racing" | "Finished";
  log_entries?: string[];
  leader_lap?: number;
  total_laps?: number;
  session_time?: number;
  active_penalty?: ActivePenalty | null;
  yellow_alerts?: YellowAlert[];
  scoreboard?: ScoreboardItem[];
  driver_lap_timings?: DriverLapTiming[];
  qualifying_state?: QualifyingState | null;
  overall_fastest_lap?: number | null;
  fastest_lap_holder?: string | null;
  endurance_state?: any;
  race_elapsed_secs?: number;
  session_mode?: string;
  broadcast_focus?: number | null;
  focus?: number | null;
  graphics_active?: boolean;
  show_grid?: boolean;
  grid_title?: string;
  grid_title_image?: string;
  sponsors?: any[];
}
