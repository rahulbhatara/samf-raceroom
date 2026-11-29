import type { Request, Response } from "express";
import { getSessionUser, type AuthenticatedRequest } from "../auth/middleware.js";
import { nowTimestamp } from "../core/raceControl.js";
import { getState } from "../state.js";
import { parseBoolField, parseIntField } from "./parse.js";

export function getMe(req: Request, res: Response): void {
  const user = (req as AuthenticatedRequest).sessionUser;
  if (!user) {
    res.status(401).json({ detail: "Authentication required" });
    return;
  }
  res.json(user.toDict());
}

export function debugOnline(_req: Request, res: Response): void {
  const onlineList = Array.from(getState().onlineDrivers);
  res.json({ online_count: onlineList.length, online_user_ids: onlineList });
}

export function getRaceData(req: Request, res: Response): void {
  const state = getState();
  const data = state.race_control.getRaceData();
  const isAdmin = getSessionUser(req)?.role === "admin";
  data.online_users = Array.from(state.onlineDrivers);
  data.online_admins = isAdmin ? Array.from(state.onlineAdmins) : [];
  if (!isAdmin) {
    data.log_entries = [];
  }
  res.json(data);
}

export function getDriverHudData(req: Request, res: Response): void {
  const driverNumber = parseIntField(req.query.id) ?? 0;
  res.json(getState().race_control.getDriverHudData(driverNumber));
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
  const parsed = parseIntField(req.query.number);
  const target = parsed !== null && parsed !== 0 ? parsed : null;
  state.race_control.broadcast_focus = target;
  state.broadcastState(true);
  res.json({ status: "ok", focus: target });
}

export function setGraphicsActive(req: Request, res: Response): void {
  const state = getState();
  state.race_control.graphics_active = parseBoolField(req.query.active) ?? true;
  state.broadcastState(true);
  res.json({ status: "ok", graphics_active: state.race_control.graphics_active });
}

export function setBroadcastGrid(req: Request, res: Response): void {
  const state = getState();
  state.race_control.show_grid = parseBoolField(req.query.active) ?? true;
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

  const lapViews = new Map<number, ReturnType<typeof rc.lapView>>();
  const getView = (dId: number): ReturnType<typeof rc.lapView> => {
    let v = lapViews.get(dId);
    if (!v) {
      v = rc.lapView(dId, tickNow);
      lapViews.set(dId, v);
    }
    return v;
  };

  const telemList: Array<Record<string, unknown>> = [];
  for (const [dId, t] of rc.drivers_telemetry.entries()) {
    const view = getView(dId);
    telemList.push({
      ...t.toDict(),
      driver_id: dId,
      current_lap_time: view.current,
      last_lap_time: view.last,
      best_lap: view.best,
    });
  }

  const enhancedDrivers = Array.from(rc.drivers.values()).map((d) => {
    const t = rc.drivers_telemetry.get(d.number);
    const view = getView(d.number);
    const speedMps = t?.speed_mps ?? 0.0;
    return {
      ...d,
      speed_kmh: Math.round(speedMps * 3.6 * 10) / 10,
      speed_mph: Math.round(speedMps * 2.23694 * 10) / 10,
      rpm: t?.rpm ?? 0,
      gear: t?.gear ?? 0,
      in_pit: Boolean(t?.in_pit),
      current_sector: t?.current_sector ?? 1,
      d_race_m: t?.d_race_m ?? 0.0,
      has_blue_flag: Boolean(t?.has_blue_flag) || d.blue_flag,
      is_finished: Boolean(t?.is_finished),
      current_lap_time: view.current,
      last_lap_time: view.last,
      best_lap: view.best,
    };
  });

  res.json({
    status: "ok",
    session_mode: rc.session_mode,
    flags: { ...rc.flag_manager.flags },
    session_time: data.race_elapsed_secs,
    leader_lap: data.leader_lap,
    total_laps: data.total_laps,
    drivers: enhancedDrivers,
    telemetry: telemList,
    endurance: rc.is_endurance && rc.endurance.active ? data.endurance_state : null,
    online_users: state.onlineDrivers.size,
  });
}
