export interface PenaltyRecord {
  infringement: string;
  seconds: number;
  timestamp: number;
}

export interface Driver {
  number: number;
  name: string;
  team: string;
  color: string;
  grid_position: number;
  photo_url: string;
  total_penalty_seconds: number;
  penalty_log: PenaltyRecord[];
  blue_flag: boolean;
  black_flag: boolean;
  give_back_warning: boolean;
  give_back_timestamp: number;
  give_back_target_number: number | null;
  give_back_remaining_seconds: number;
}

export function createDriver(
  number: number,
  name: string,
  team: string,
  color: string,
  gridPosition: number,
  photoUrl = "",
): Driver {
  return {
    number,
    name,
    team,
    color,
    grid_position: gridPosition,
    photo_url: photoUrl,
    total_penalty_seconds: 0,
    penalty_log: [],
    blue_flag: false,
    black_flag: false,
    give_back_warning: false,
    give_back_timestamp: 0.0,
    give_back_target_number: null,
    give_back_remaining_seconds: 0.0,
  };
}
