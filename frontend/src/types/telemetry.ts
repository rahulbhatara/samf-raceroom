export interface TelemetryInput {
  driver_id: number;
  driver_name: string;
  team_color: string;
  team: string;
  current_lap: number;
  d_race_m: number;
  speed_mps: number;
  in_pit: boolean;
  has_blue_flag: boolean;
  pos_x: number;
  pos_y: number;
  current_sector?: number;
  time_diff?: number;
  penalty_seconds?: number;
  is_hazard?: boolean;
  is_finished?: boolean;
  current_lap_time?: number;
  last_lap_time?: number;
  best_lap?: number | null;
  lap_count?: number;
  is_fastest_overall?: boolean;
  last_lap_recorded_at?: number;
}

export interface DriversTelemetry extends TelemetryInput {}

export interface ScoreboardUpdate {
  set_time: number;
  scoreboard: Array<{
    car_number: number;
    position: number;
    name: string;
    delta: number;
    interval: number;
    current_lap: number;
    best_lap?: number | null;
    is_in_pit?: boolean;
    has_penalty?: boolean;
  }>;
  total_laps: number;
}
