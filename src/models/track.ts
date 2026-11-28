import { z } from "zod";

export const TrackPointSchema = z.object({
  x: z.number(),
  y: z.number(),
  z: z.number(),
  dist: z.number(),
});

export const PitPointSchema = z.object({
  x: z.number(),
  y: z.number(),
  z: z.number(),
});

export const SectorDefSchema = z.object({
  sector: z.number().int(),
  start_dist: z.number(),
  end_dist: z.number(),
});

export const FinishPointSchema = z.object({
  x: z.number(),
  y: z.number(),
});

export const BoundingBoxSchema = z.object({
  min_x: z.number(),
  max_x: z.number(),
  min_y: z.number(),
  max_y: z.number(),
});

export const TrackDefinitionSchema = z.object({
  format_version: z.number().int(),
  track_id: z.string(),
  track_name: z.string(),
  total_length_m: z.number(),
  total_laps: z.number().int(),
  bounding_box: BoundingBoxSchema,
  centerline: z.array(TrackPointSchema),
  sectors: z.array(SectorDefSchema),
  pit_lane: z.array(PitPointSchema),
  finish_line: FinishPointSchema,
  svg_path: z.string(),
  pit_svg_path: z.string().default(""),
});

export type TrackPoint = z.infer<typeof TrackPointSchema>;
export type PitPoint = z.infer<typeof PitPointSchema>;
export type SectorDef = z.infer<typeof SectorDefSchema>;
export type FinishPoint = z.infer<typeof FinishPointSchema>;
export type BoundingBox = z.infer<typeof BoundingBoxSchema>;
export type TrackDefinition = z.infer<typeof TrackDefinitionSchema>;
