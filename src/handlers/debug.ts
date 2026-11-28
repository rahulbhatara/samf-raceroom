import type { Request, Response } from "express";
import { nowTimestamp } from "../core/raceControl.js";
import { getState } from "../state.js";

function getBodyRecord(req: Request): Record<string, unknown> {
  return req.body && typeof req.body === "object"
    ? (req.body as Record<string, unknown>)
    : {};
}

export function getDebugState(_req: Request, res: Response): void {
  const state = getState();
  const raceData = state.race_control.getRaceData();
  const driversTelemetry: Record<string, unknown> = {};
  for (const [k, v] of state.race_control.drivers_telemetry.entries()) {
    driversTelemetry[String(k)] = v;
  }
  const track = state.race_control.getTrackDef();
  const connections = Array.from(state.debug_connections.values());

  res.json({
    race_data: raceData,
    drivers_telemetry: driversTelemetry,
    track_loaded: track !== null,
    track_name: track ? track.track_name : null,
    timestamp: nowTimestamp(),
    connections,
  });
}

export function blockConnection(req: Request, res: Response): void {
  const state = getState();
  const body = getBodyRecord(req);
  const ip = typeof body.ip === "string" ? body.ip : "";
  if (!ip) {
    res.status(422).json({ detail: "ip is required" });
    return;
  }
  state.blocked_ips.add(ip);
  res.json({ status: "IP blocked", ip });
}

export function unblockConnection(req: Request, res: Response): void {
  const state = getState();
  const body = getBodyRecord(req);
  const ip = typeof body.ip === "string" ? body.ip : "";
  if (!ip) {
    res.status(422).json({ detail: "ip is required" });
    return;
  }
  state.blocked_ips.delete(ip);
  res.json({ status: "IP unblocked", ip });
}
