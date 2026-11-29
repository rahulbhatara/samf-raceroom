import type { Request, Response } from "express";
import { nowTimestamp } from "../core/raceControl.js";
import { getState } from "../state.js";
import { bodyRecord } from "./parse.js";

export function getDebugState(_req: Request, res: Response): void {
  const state = getState();
  const driversTelemetry: Record<string, unknown> = {};
  for (const [k, v] of state.race_control.drivers_telemetry.entries()) {
    driversTelemetry[String(k)] = v;
  }
  const track = state.race_control.getTrackDef();

  res.json({
    race_data: state.race_control.getRaceData(),
    drivers_telemetry: driversTelemetry,
    track_loaded: track !== null,
    track_name: track ? track.track_name : null,
    timestamp: nowTimestamp(),
    connections: Array.from(state.debug_connections.values()),
  });
}

export function blockConnection(req: Request, res: Response): void {
  const ip = typeof bodyRecord(req).ip === "string" ? (bodyRecord(req).ip as string).trim() : "";
  if (!ip) {
    res.status(422).json({ detail: "ip is required" });
    return;
  }
  getState().blocked_ips.add(ip);
  res.json({ status: "IP blocked", ip });
}

export function unblockConnection(req: Request, res: Response): void {
  const ip = typeof bodyRecord(req).ip === "string" ? (bodyRecord(req).ip as string).trim() : "";
  if (!ip) {
    res.status(422).json({ detail: "ip is required" });
    return;
  }
  getState().blocked_ips.delete(ip);
  res.json({ status: "IP unblocked", ip });
}
