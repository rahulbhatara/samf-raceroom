export interface TrackPoint {
  x: number;
  y: number;
  z: number;
  dist: number;
}

export interface PitPoint {
  x: number;
  y: number;
  z: number;
}

export interface SectorDef {
  sector: number;
  start_dist: number;
  end_dist: number;
}

export interface FinishPoint {
  x: number;
  y: number;
}

export interface BoundingBox {
  min_x: number;
  max_x: number;
  min_y: number;
  max_y: number;
}

export interface TrackDefinition {
  format_version?: number;
  track_id: string;
  track_name: string;
  total_length_m?: number;
  total_laps?: number;
  bounding_box: BoundingBox;
  centerline: TrackPoint[];
  sectors?: SectorDef[];
  pit_lane?: PitPoint[];
  finish_line?: FinishPoint;
  svg_path?: string;
  pit_svg_path?: string;
}

