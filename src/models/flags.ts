export interface Flags {
  green: boolean;
  yellow_flag: boolean;
  sector_1: boolean;
  sector_2: boolean;
  sector_3: boolean;
  red_flag: boolean;
  safety_car: boolean;
  sc_ending: boolean;
  formation_lap: boolean;
  checkered_flag: boolean;
}

export interface FlagEvents {
  safety_car_end_time: number;
  green_flag_end_time: number;
  sequence_start_time: number;
}

export interface YellowAlert {
  sector: number;
  reason: string;
  driver_id: number;
  driver_name: string;
  timestamp: number;
}

export function createDefaultFlags(): Flags {
  return {
    green: false,
    yellow_flag: false,
    sector_1: false,
    sector_2: false,
    sector_3: false,
    red_flag: false,
    safety_car: false,
    sc_ending: false,
    formation_lap: false,
    checkered_flag: false,
  };
}

export function createDefaultFlagEvents(): FlagEvents {
  return {
    safety_car_end_time: 0.0,
    green_flag_end_time: 0.0,
    sequence_start_time: 0.0,
  };
}
