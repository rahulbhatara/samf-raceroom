import { z } from "zod";
import type { Driver } from "./driver.js";
import type { Flags, FlagEvents, YellowAlert } from "./flags.js";
import type { DriverLapTimingPublic, DriverTelemetryPublic, QualifyingState } from "./telemetry.js";

export enum RaceState {
  PRE_RACE = "PreRace",
  RACING = "Racing",
  FINISHED = "Finished",
}

export interface Penalty {
  driver_id: number;
  driver_name: string;
  number: number;
  infringement: string;
  penalty_type: string;
  timestamp: number;
}

export const EnduranceCarInputSchema = z.object({
  car_number: z.coerce.number().int(),
  team_name: z.string().nullable().optional(),
  car_class: z.string().nullable().optional(),
  color: z.string().nullable().optional(),
  driver_1: z.string().nullable().optional(),
  driver_2: z.string().nullable().optional(),
  driver_3: z.string().nullable().optional(),
  driver_1_photo: z.string().nullable().optional(),
  driver_2_photo: z.string().nullable().optional(),
  driver_3_photo: z.string().nullable().optional(),
  grid_position: z.coerce.number().int().nullable().optional(),
});

export type EnduranceCarInput = z.infer<typeof EnduranceCarInputSchema>;

export interface EnduranceCarPublic {
  car_number: number;
  grid_position: number;
  team_name: string;
  car_class: string;
  color: string;
  drivers: string[];
  driver_photos: string[];
  active_driver: string;
  total_laps: number;
  total_checkpoints: number;
  current_sector: number;
  d_race_m: number;
  pos_x: number;
  pos_y: number;
  logo_url: string;
  in_pit: boolean;
  is_out_lap: boolean;
  time_diff: number;
  gap_to_overall_leader: number;
  interval_overall: number;
  gap_to_class_leader: number;
  interval_in_class: number;
  gap_frozen: boolean;
  overall_position: number;
  class_position: number;
  best_lap: number | null;
  last_lap_time: number | null;
  current_lap_time: number;
  is_finished: boolean;
  penalty_seconds: number;
  has_blue_flag: boolean;
  give_back_active: boolean;
  give_back_target: number | null;
  give_back_remaining_seconds: number;
}

export interface EnduranceState {
  phase: string;
  display_time: number;
  buffer_seconds: number;
  cars: EnduranceCarPublic[];
  classes: string[];
  class_leaders: Record<string, number>;
  class_fastest_laps: Record<string, number>;
  class_fastest_lap_holders: Record<string, string>;
  overall_leader_car: number | null;
}

export interface SponsorPayload {
  id: number;
  name: string;
  logo_url: string;
  logoUrl: string;
  aspect_ratio: string;
  aspectRatio: string;
  headline: string;
  subtitle: string;
  display_order: number;
  displayOrder: number;
  is_active: boolean;
  isActive: boolean;
}

export interface RaceDataResponse {
  flags: Flags;
  flag_events: FlagEvents;
  active_penalty: Penalty | null;
  drivers: Driver[];
  race_state: RaceState;
  log_entries: string[];
  online_users: number[];
  online_admins: string[];
  yellow_alerts: YellowAlert[];
  leader_lap: number;
  total_laps: number;
  drivers_telemetry: DriverTelemetryPublic[];
  driver_lap_timings: DriverLapTimingPublic[];
  qualifying_state: QualifyingState | null;
  overall_fastest_lap: number | null;
  fastest_lap_holder: string | null;
  session_mode: string;
  endurance_state: EnduranceState | null;
  race_elapsed_secs: number;
  team_logos: Record<string, string>;
  broadcast_focus: number | null;
  graphics_active: boolean;
  show_grid: boolean;
  grid_title: string;
  grid_title_image: string;
  sponsors: SponsorPayload[];
}

export interface DriverHudData {
  driver: Driver | null;
  flags: Flags;
  flag_events: FlagEvents;
  active_penalty: Penalty | null;
  current_lap_time: number;
  last_lap_time: number;
  best_lap: number | null;
  personal_position: number;
  personal_lap: number;
  time_diff: number;
  total_laps: number;
  leader_lap: number;
  give_back_active: boolean;
  give_back_target_number: number | null;
  give_back_remaining_seconds: number;
  car_class: string | null;
  class_position: number | null;
  gap_to_class_leader: number | null;
}
