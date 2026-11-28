import { z } from "zod";
import type { Flags, FlagEvents } from "./flags.js";
import type { EnduranceState } from "./race.js";

export class DriverTelemetry {
  pos_x = 0.0;
  pos_y = 0.0;
  pos_z = 0.0;

  track_dist = 0.0;
  prev_track_dist = 0.0;
  d_race_m = 0.0;
  current_lap = 0;
  current_sector = 1;
  last_checkpoint = 0;

  speed_mps = 0.0;
  health = 0.0;
  prev_health = 0.0;
  engine = false;
  prev_engine = false;

  fuel = 0.0;
  rpm = 0.0;
  gear = 0;

  in_pit = false;
  pit_violation_start = 0.0;
  pit_penalty_cooldown = 0.0;

  last_lap_cross_time = 0.0;

  has_blue_flag = false;
  blue_flag_requester: number | null = null;

  time_diff = 0.0;
  is_finished = false;
  has_jump_started = false;

  give_back_active = false;
  give_back_target_number: number | null = null;
  give_back_remaining_seconds = 0.0;

  last_telemetry_at = 0.0;
  engine_off_since = 0.0;

  reset(): void {
    this.d_race_m = 0.0;
    this.track_dist = 0.0;
    this.prev_track_dist = 0.0;
    this.current_lap = 0;
    this.current_sector = 1;
    this.last_checkpoint = 0;
    this.in_pit = false;
    this.pit_violation_start = 0.0;
    this.pit_penalty_cooldown = 0.0;
    this.has_blue_flag = false;
    this.blue_flag_requester = null;
    this.last_lap_cross_time = 0.0;
    this.time_diff = 0.0;
    this.is_finished = false;
    this.has_jump_started = false;
    this.give_back_active = false;
    this.give_back_target_number = null;
    this.give_back_remaining_seconds = 0.0;
    this.last_telemetry_at = 0.0;
    this.engine_off_since = 0.0;
    this.health = 0.0;
    this.prev_health = 0.0;
    this.engine = false;
    this.prev_engine = false;
  }

  toDict(): Record<string, unknown> {
    return {
      pos_x: this.pos_x,
      pos_y: this.pos_y,
      pos_z: this.pos_z,
      track_dist: this.track_dist,
      d_race_m: this.d_race_m,
      current_lap: this.current_lap,
      current_sector: this.current_sector,
      last_checkpoint: this.last_checkpoint,
      speed_mps: this.speed_mps,
      health: this.health,
      engine: this.engine,
      fuel: this.fuel,
      rpm: this.rpm,
      gear: this.gear,
      in_pit: this.in_pit,
      has_blue_flag: this.has_blue_flag,
      time_diff: this.time_diff,
      has_jump_started: this.has_jump_started,
    };
  }
}

export const TelemetryInputSchema = z.object({
  driver_id: z.coerce.number().int().default(0),
  odometer_miles: z.coerce.number().default(0.0),
  speed_mps: z.coerce.number().default(0.0),
  health: z.coerce.number().default(0.0),
  engine: z.boolean().default(false),
  fuel: z.coerce.number().default(0.0),
  rpm: z.coerce.number().default(0.0),
  gear: z.coerce.number().int().default(0),
  blue_flag_request: z.boolean().nullable().optional().default(null),
});

export type TelemetryInput = z.infer<typeof TelemetryInputSchema>;

export interface DriverTelemetryPublic {
  driver_id: number;
  driver_name: string;
  team_color: string;
  team: string;
  logo_url: string;
  current_lap: number;
  d_race_m: number;
  speed_mps: number;
  in_pit: boolean;
  has_blue_flag: boolean;
  pos_x: number;
  pos_y: number;
  current_sector: number;
  time_diff: number;
  rpm: number | null;
  gear: number | null;
  penalty_seconds: number;
  is_hazard: boolean;
  is_finished: boolean;
  finish_order_idx: number | null;
  give_back_active: boolean;
  give_back_target_number: number | null;
  give_back_remaining_seconds: number;
  gap_to_leader: number;
  interval: number;
  laps_behind_leader: number;
  laps_behind_prev: number;
  gap_frozen: boolean;
  current_lap_time: number;
  last_lap_time: number;
  best_lap: number | null;
  lap_count: number;
  is_fastest_overall: boolean;
  last_lap_recorded_at: number;
}

export interface DriverLapTimingPublic {
  driver_id: number;
  driver_name: string;
  current_lap_time: number;
  last_lap_time: number;
  best_lap: number | null;
  lap_count: number;
  is_fastest_overall: boolean;
}

export interface QualifyingState {
  phase: string;
  display_time: number;
  session_best: number | null;
}

export interface RaceSessionState {
  track_name: string | null;
  total_laps: number;
  leader_lap: number;
  race_elapsed_secs: number;
  drivers_telemetry: DriverTelemetryPublic[];
  flags: Flags | null;
  flag_events: FlagEvents | null;
  driver_lap_timings: DriverLapTimingPublic[];
  qualifying_state: QualifyingState | null;
  overall_fastest_lap: number | null;
  fastest_lap_holder: string | null;
  session_mode: string;
  endurance_state: EnduranceState | null;
}
