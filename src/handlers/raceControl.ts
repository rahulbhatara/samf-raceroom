import type { Request, Response } from "express";
import type { AuthenticatedRequest } from "../auth/middleware.js";
import { nowTimestamp } from "../core/raceControl.js";
import { getState } from "../state.js";

function parseBoolQuery(val: unknown, defaultVal: boolean): boolean {
  if (val === undefined || val === null) return defaultVal;
  const s = String(val).trim().toLowerCase();
  if (s === "true" || s === "1" || s === "yes" || s === "on") return true;
  if (s === "false" || s === "0" || s === "no" || s === "off") return false;
  return defaultVal;
}

export function getMe(req: Request, res: Response): void {
  const user = (req as AuthenticatedRequest).sessionUser;
  if (!user) {
    res.status(401).json({ detail: "Authentication required" });
    return;
  }
  res.json(user.toDict());
}

export function debugOnline(_req: Request, res: Response): void {
  const state = getState();
  const onlineList = Array.from(state.onlineDrivers);
  res.json({
    online_count: onlineList.length,
    online_user_ids: onlineList,
  });
}

export function getRaceData(_req: Request, res: Response): void {
  const state = getState();
  const data = state.race_control.getRaceData();
  data.online_users = Array.from(state.onlineDrivers);
  data.online_admins = Array.from(state.onlineAdmins);
  res.json(data);
}

export function getDriverHudData(req: Request, res: Response): void {
  const state = getState();
  const rawId = req.query.id;
  const parsed = rawId !== undefined ? Number(rawId) : 0;
  const driverNumber = Number.isInteger(parsed) ? parsed : 0;
  const data = state.race_control.getDriverHudData(driverNumber);
  res.json(data);
}

export function startSequence(_req: Request, res: Response): void {
  const state = getState();
  state.race_control.startGridSequence();
  state.broadcastState();
  res.json({ status: "Grid sequence started" });
}

export function endRace(_req: Request, res: Response): void {
  const state = getState();
  state.race_control.endRace();
  state.broadcastState();
  res.json({ status: "Race ended" });
}

export function resetRace(_req: Request, res: Response): void {
  const state = getState();
  state.race_control.resetRace();
  state.last_cef_time = 0.0;
  state.last_cef_payload = null;
  state.broadcastState();
  res.json({ status: "Race reset" });
}

export function clearLog(_req: Request, res: Response): void {
  const state = getState();
  state.race_control.clearLogEntries();
  state.broadcastState();
  res.json({ status: "Log cleared" });
}

export function setBroadcastFocus(req: Request, res: Response): void {
  const state = getState();
  const rawNum = req.query.number;
  let target: number | null = null;
  if (rawNum !== undefined && rawNum !== "") {
    const parsed = Number(rawNum);
    if (Number.isInteger(parsed) && parsed !== 0) {
      target = parsed;
    }
  }
  state.race_control.broadcast_focus = target;
  state.broadcastState(true);
  res.json({ status: "ok", focus: target });
}

export function setGraphicsActive(req: Request, res: Response): void {
  const state = getState();
  state.race_control.graphics_active = parseBoolQuery(req.query.active, true);
  state.broadcastState(true);
  res.json({ status: "ok", graphics_active: state.race_control.graphics_active });
}

export function setBroadcastGrid(req: Request, res: Response): void {
  const state = getState();
  state.race_control.show_grid = parseBoolQuery(req.query.active, true);
  state.broadcastState(true);
  res.json({ status: "ok", show_grid: state.race_control.show_grid });
}

export function setGridTitle(req: Request, res: Response): void {
  const state = getState();
  if (typeof req.query.title === "string") {
    state.race_control.grid_title = req.query.title.trim() || "STARTING GRID";
  }
  if (typeof req.query.image_url === "string") {
    state.race_control.grid_title_image = req.query.image_url.trim();
  }
  state.broadcastState(true);
  res.json({
    status: "ok",
    grid_title: state.race_control.grid_title,
    grid_title_image: state.race_control.grid_title_image,
  });
}

export function getLiveStatistics(_req: Request, res: Response): void {
  const state = getState();
  const tickNow = nowTimestamp();
  const rc = state.race_control;
  const data = rc.getRaceData(tickNow);
  const sessionMode = rc.session_mode;
  const flags = { ...rc.flag_manager.flags };

  const telemList: Array<Record<string, unknown>> = [];
  const telemMap = new Map<number, Record<string, unknown>>();

  for (const [dId, t] of rc.drivers_telemetry.entries()) {
    const tDict = t.toDict();
    tDict.driver_id = dId;
    const view = rc.lapView(dId, tickNow);
    tDict.current_lap_time = view.current;
    tDict.last_lap_time = view.last;
    tDict.best_lap = view.best;
    telemList.push(tDict);
    telemMap.set(dId, tDict);
  }

  const enhancedDrivers = Array.from(rc.drivers.values()).map((d) => {
    const dId = d.number;
    const t = telemMap.get(dId);
    const view = rc.lapView(dId, tickNow);
    const speedMps = Number(t?.speed_mps ?? 0.0) || 0.0;
    return {
      ...d,
      speed_kmh: Math.round(speedMps * 3.6 * 10) / 10,
      speed_mph: Math.round(speedMps * 2.23694 * 10) / 10,
      rpm: Number(t?.rpm ?? 0),
      gear: Number(t?.gear ?? 0),
      in_pit: Boolean(t?.in_pit ?? false),
      current_sector: Number(t?.current_sector ?? 1),
      d_race_m: Number(t?.d_race_m ?? 0.0),
      has_blue_flag: Boolean(t?.has_blue_flag) || d.blue_flag,
      is_finished: Boolean(rc.drivers_telemetry.get(dId)?.is_finished ?? false),
      current_lap_time: view.current,
      last_lap_time: view.last,
      best_lap: view.best,
    };
  });

  const enduranceInfo =
    sessionMode === "endurance" && rc.endurance.active ? data.endurance_state : null;

  res.json({
    status: "ok",
    session_mode: sessionMode,
    flags,
    session_time: data.race_elapsed_secs,
    leader_lap: data.leader_lap,
    total_laps: data.total_laps,
    drivers: enhancedDrivers,
    telemetry: telemList,
    endurance: enduranceInfo,
    online_users: state.onlineDrivers.size,
  });
}
