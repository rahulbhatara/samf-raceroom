import type { Request, Response } from "express";
import { z } from "zod";
import { TelemetryInputSchema } from "../models/telemetry.js";
import { getState } from "../state.js";
import { ingestScoreboard } from "./ws.js";

const ScoreboardPositionSchema = z.object({
  x: z.coerce.number().default(0.0),
  y: z.coerce.number().default(0.0),
  z: z.coerce.number().default(0.0),
});

const ScoreboardEntrySchema = z
  .object({
    name: z.string(),
    checkpoints: z.coerce.number().int().default(0),
    time_diff: z.coerce.number().optional(),
    timeDiff: z.coerce.number().optional(),
    position: ScoreboardPositionSchema.default({ x: 0.0, y: 0.0, z: 0.0 }),
    car_number: z.coerce.number().int().optional(),
    id: z.coerce.number().int().optional(),
    number: z.coerce.number().int().optional(),
    is_finished: z.boolean().optional(),
  })
  .transform((e) => ({
    name: e.name,
    checkpoints: e.checkpoints,
    time_diff: e.time_diff ?? e.timeDiff ?? 0.0,
    position: e.position,
    car_number: e.car_number,
    id: e.id,
    number: e.number,
    is_finished: e.is_finished ?? false,
  }));

const ScoreboardUpdateSchema = z
  .object({
    set_time: z.coerce.number().nullable().optional(),
    setTime: z.coerce.number().nullable().optional(),
    seconds: z.coerce.number().nullable().optional(),
    time: z.coerce.number().nullable().optional(),
    scoreboard: z.array(ScoreboardEntrySchema).default([]),
    total_laps: z.coerce.number().int().optional(),
    totalLaps: z.coerce.number().int().optional(),
    setLap: z.coerce.number().int().optional(),
    set_lap: z.coerce.number().int().optional(),
  })
  .transform((d) => ({
    set_time: d.set_time ?? d.setTime ?? d.seconds ?? d.time ?? null,
    scoreboard: d.scoreboard,
    total_laps: d.total_laps ?? d.totalLaps ?? d.setLap ?? d.set_lap ?? 0,
  }));

export function uploadTrackdef(req: Request, res: Response): void {
  const state = getState();
  const bodyStr =
    typeof req.body === "string"
      ? req.body
      : Buffer.isBuffer(req.body)
        ? req.body.toString("utf-8")
        : JSON.stringify(req.body ?? {});

  try {
    const name = state.race_control.loadTrackDef(bodyStr);
    state.broadcastState();
    res.json({ status: "Track loaded", track_name: name });
  } catch {
    res.json({ status: "error", error: "Invalid track definition format" });
  }
}

export function getTrackdef(_req: Request, res: Response): void {
  const state = getState();
  const td = state.race_control.getTrackDef();
  if (td) {
    res.json(td);
  } else {
    res.json({ error: "No track loaded" });
  }
}

export function updateScoreboard(req: Request, res: Response): void {
  const parsed = ScoreboardUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(422).json({ detail: parsed.error.issues });
    return;
  }

  const state = getState();
  const inputData = parsed.data;
  ingestScoreboard(
    state,
    JSON.stringify(inputData),
    inputData.scoreboard,
    inputData.set_time,
    inputData.total_laps,
  );
  res.json({ status: "ok" });
}

export function setGrid(_req: Request, res: Response): void {
  const state = getState();
  state.race_control.setGrid();
  state.broadcastState();
  res.json({ status: "Grid set" });
}

export function restartRaceV2(_req: Request, res: Response): void {
  const state = getState();
  state.race_control.restartRace();
  state.last_cef_time = 0.0;
  state.last_cef_payload = null;
  state.broadcastState();
  res.json({ status: "Race restarted" });
}

export function resetPenalties(_req: Request, res: Response): void {
  const state = getState();
  state.race_control.resetPenalties();
  state.broadcastState();
  res.json({ status: "Penalties reset" });
}

export function receiveTelemetry(req: Request, res: Response): void {
  const parsed = TelemetryInputSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(422).json({ detail: parsed.error.issues });
    return;
  }

  const state = getState();
  const flagChanged = state.race_control.processTelemetry(parsed.data);
  state.broadcaster.markLive();
  if (flagChanged) {
    state.broadcastState(true);
  }
  res.json({ status: "ok" });
}

export function getRaceSession(_req: Request, res: Response): void {
  const state = getState();
  res.json(state.race_control.getRaceSessionState());
}
