import {
  TrackDefinitionSchema,
  type PitPoint,
  type TrackDefinition,
  type TrackPoint,
} from "../models/track.js";
import { config } from "./config.js";

function cellKey(cx: number, cy: number): string {
  return `${cx}:${cy}`;
}

export class TrackManager {
  track_def: TrackDefinition | null = null;
  private spatialIndex = new Map<string, TrackPoint[]>();
  private pitSpatialIndex = new Map<string, PitPoint[]>();
  private readonly spatialCellSize = config.SPATIAL_CELL_SIZE;

  loadTrackDef(jsonStr: string): string {
    const parsed: unknown = JSON.parse(jsonStr);
    const td = TrackDefinitionSchema.parse(parsed);
    this.track_def = td;
    this.spatialIndex = TrackManager.buildSpatialIndex(td.centerline, this.spatialCellSize);
    this.pitSpatialIndex = TrackManager.buildSpatialIndex(td.pit_lane, this.spatialCellSize);
    return td.track_name;
  }

  getTrackDef(): TrackDefinition | null {
    return this.track_def;
  }

  private static buildSpatialIndex<T extends { x: number; y: number }>(
    points: T[],
    cellSize: number,
  ): Map<string, T[]> {
    const index = new Map<string, T[]>();
    for (const pt of points) {
      const cx = Math.floor(pt.x / cellSize);
      const cy = Math.floor(pt.y / cellSize);
      const key = cellKey(cx, cy);
      let bucket = index.get(key);
      if (!bucket) {
        bucket = [];
        index.set(key, bucket);
      }
      bucket.push(pt);
    }
    return index;
  }

  projectToCenterline(x: number, y: number): [number, number] {
    if (!this.track_def || this.track_def.centerline.length === 0) {
      return [0.0, 1];
    }

    const track = this.track_def;
    const cs = this.spatialCellSize;
    const cx = Math.floor(x / cs);
    const cy = Math.floor(y / cs);

    let candidates: TrackPoint[] = [];
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const bucket = this.spatialIndex.get(cellKey(cx + dx, cy + dy));
        if (bucket) {
          for (const pt of bucket) {
            candidates.push(pt);
          }
        }
      }
    }

    if (candidates.length === 0) {
      candidates = track.centerline;
    }

    let minDistSq = Number.POSITIVE_INFINITY;
    let bestTrackDist = 0.0;

    for (const pt of candidates) {
      const ddx = x - pt.x;
      const ddy = y - pt.y;
      const dSq = ddx * ddx + ddy * ddy;
      if (dSq < minDistSq) {
        minDistSq = dSq;
        bestTrackDist = pt.dist;
      }
    }

    let sector = 1;
    for (const s of track.sectors) {
      if (s.start_dist <= bestTrackDist && bestTrackDist < s.end_dist) {
        sector = s.sector;
        break;
      }
    }

    const lastSector = track.sectors[track.sectors.length - 1];
    if (lastSector && bestTrackDist >= lastSector.end_dist) {
      sector = lastSector.sector;
    }

    return [bestTrackDist, sector];
  }

  isInPit(x: number, y: number, threshold = config.PIT_DETECTION_THRESHOLD): boolean {
    if (!this.track_def) {
      return false;
    }
    const thresholdSq = threshold * threshold;
    const cs = this.spatialCellSize;
    const cx = Math.floor(x / cs);
    const cy = Math.floor(y / cs);
    const cellRange = Math.max(1, Math.floor(threshold / cs) + 1);

    for (let dx = -cellRange; dx <= cellRange; dx++) {
      for (let dy = -cellRange; dy <= cellRange; dy++) {
        const bucket = this.pitSpatialIndex.get(cellKey(cx + dx, cy + dy));
        if (!bucket) {
          continue;
        }
        for (const pt of bucket) {
          const ddx = x - pt.x;
          const ddy = y - pt.y;
          if (ddx * ddx + ddy * ddy < thresholdSq) {
            return true;
          }
        }
      }
    }
    return false;
  }
}
