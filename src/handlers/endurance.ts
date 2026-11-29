import type { Request, Response } from "express";
import { z } from "zod";
import { getSessionUser } from "../auth/middleware.js";
import { normalizeClassDisplay } from "../core/flagManager.js";
import { nowTimestamp } from "../core/raceControl.js";
import { enduranceCarToDict, type DbDriver } from "../db/database.js";
import { EnduranceCarInputSchema, RaceState } from "../models/race.js";
import { getState, type AppState } from "../state.js";
import { bodyRecord, parseIntField } from "./parse.js";

const ManualSwapInputSchema = z.object({
  car_number: z.coerce.number().int(),
  driver_name: z.string().min(1),
});

const SessionModeInputSchema = z.object({
  mode: z.string().min(1),
});

function reloadStandardDrivers(state: AppState, dbDrivers: DbDriver[]): void {
  state.race_control.clearDrivers();
  for (const d of dbDrivers) {
    state.race_control.addDriver(d.number, d.name, d.team, d.color, d.grid_position, d.photo_url);
  }
  state.race_control.rebuildNameCache();
}

export function getEnduranceCars(_req: Request, res: Response): void {
  const cars = getState().db.getAllEnduranceCars();
  res.json(cars.map((c) => enduranceCarToDict(c)));
}

export function addEnduranceCar(req: Request, res: Response): void {
  const parsed = EnduranceCarInputSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(422).json({ detail: parsed.error.issues });
    return;
  }

  const input = parsed.data;
  const state = getState();
  const race = state.race_control;

  let gridPos = input.grid_position ?? 0;
  if (gridPos <= 0 && race.is_endurance) {
    const existingDriver = race.drivers.get(input.car_number);
    if (existingDriver && existingDriver.grid_position > 0) {
      gridPos = existingDriver.grid_position;
    }
  }

  state.db.createEnduranceCar({
    car_number: input.car_number,
    team_name: input.team_name || `Team #${input.car_number}`,
    car_class: normalizeClassDisplay(input.car_class || "HYPERCAR"),
    color: input.color || "#E10600",
    driver_1: input.driver_1 || `Driver #${input.car_number}`,
    driver_2: input.driver_2 || "",
    driver_3: input.driver_3 || "",
    grid_position: gridPos,
    driver_1_photo: input.driver_1_photo || "",
    driver_2_photo: input.driver_2_photo || "",
    driver_3_photo: input.driver_3_photo || "",
  });

  race.endurance.loadCars(state.db.getAllEnduranceCars());
  if (race.is_endurance) {
    race.syncEnduranceCarsToDrivers();
  }

  state.broadcastState();
  res.json({ status: "ok", message: `Car #${input.car_number} added` });
}

export function updateEnduranceCar(req: Request, res: Response): void {
  const parsed = EnduranceCarInputSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(422).json({ detail: parsed.error.issues });
    return;
  }

  const input = parsed.data;
  const state = getState();
  const race = state.race_control;

  const success = state.db.updateEnduranceCar(input.car_number, {
    team_name: input.team_name ?? undefined,
    car_class: input.car_class ? normalizeClassDisplay(input.car_class) : undefined,
    color: input.color ?? undefined,
    driver_1: input.driver_1 ?? undefined,
    driver_2: input.driver_2 ?? undefined,
    driver_3: input.driver_3 ?? undefined,
    grid_position: input.grid_position ?? undefined,
    driver_1_photo: input.driver_1_photo ?? undefined,
    driver_2_photo: input.driver_2_photo ?? undefined,
    driver_3_photo: input.driver_3_photo ?? undefined,
  });

  if (!success) {
    res.status(404).json({ error: `Car #${input.car_number} not found` });
    return;
  }

  race.endurance.loadCars(state.db.getAllEnduranceCars());
  if (race.is_endurance) {
    if (input.grid_position && race.drivers.has(input.car_number)) {
      race.drivers.get(input.car_number)!.grid_position = input.grid_position;
    }
    race.syncEnduranceCarsToDrivers();
  }

  state.broadcastState();
  res.json({ status: "ok", message: `Car #${input.car_number} updated` });
}

export function deleteEnduranceCar(req: Request, res: Response): void {
  const state = getState();
  const race = state.race_control;
  const carNumber = parseIntField(bodyRecord(req).car_number);

  if (carNumber === null || carNumber <= 0) {
    res.status(400).json({ error: "Invalid car_number" });
    return;
  }

  state.db.deleteEnduranceCar(carNumber);
  race.endurance.loadCars(state.db.getAllEnduranceCars());
  if (race.is_endurance) {
    race.removeDriver(carNumber);
    race.syncEnduranceCarsToDrivers();
  }

  state.broadcastState();
  res.json({ status: "ok", message: `Car #${carNumber} deleted` });
}

export function clearEnduranceCars(_req: Request, res: Response): void {
  const state = getState();
  const race = state.race_control;
  state.db.clearEnduranceCars();

  if (race.is_endurance) {
    for (const cNum of Array.from(race.endurance.cars.keys())) {
      race.removeDriver(cNum);
    }
  }
  race.endurance.loadCars([]);
  race.rebuildNameCache();

  state.broadcastState();
  res.json({ status: "ok", message: "All endurance cars cleared" });
}

export function manualDriverSwap(req: Request, res: Response): void {
  const parsed = ManualSwapInputSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(422).json({ detail: parsed.error.issues });
    return;
  }

  const state = getState();
  const race = state.race_control;
  const swapped = race.endurance.manualDriverSwap(
    parsed.data.car_number,
    parsed.data.driver_name,
    race.lap_timing,
    nowTimestamp(),
  );

  if (!swapped) {
    res.status(404).json({ error: `Car #${parsed.data.car_number} not found` });
    return;
  }

  if (race.is_endurance) {
    race.syncEnduranceCarsToDrivers();
  }
  state.broadcastState();
  res.json({ status: "ok", message: `Driver swapped to ${parsed.data.driver_name}` });
}

export function setSessionMode(req: Request, res: Response): void {
  // Only allow localhost bypass for direct loopback connections without reverse-proxy forwarding
  const remoteAddr = req.socket.remoteAddress ?? "";
  const isLocalhost =
    !req.headers["x-forwarded-for"] &&
    (remoteAddr === "127.0.0.1" || remoteAddr === "::1" || remoteAddr === "::ffff:127.0.0.1");

  const user = getSessionUser(req);
  if (!isLocalhost && (!user || user.role !== "admin")) {
    res.status(401).json({ error: "Admin required" });
    return;
  }

  const parsed = SessionModeInputSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(422).json({ detail: parsed.error.issues });
    return;
  }

  const mode = parsed.data.mode.toLowerCase().trim();
  if (mode !== "sprint" && mode !== "qualifying" && mode !== "endurance") {
    res.status(400).json({ error: "Invalid mode. Choose sprint, qualifying, or endurance" });
    return;
  }

  const state = getState();
  const race = state.race_control;
  const enduranceCars = state.db.getAllEnduranceCars();
  const dbDrivers = state.db.getAllDrivers();

  race.session_mode = mode;
  race.flags.checkered_flag = false;
  race.race_elapsed_secs = 0.0;
  race.leader_lap = 0;
  if (race.race_state === RaceState.FINISHED) {
    race.race_state = RaceState.PRE_RACE;
  }
  state.last_cef_payload = null;
  state.last_cef_time = 0.0;

  if (mode === "endurance") {
    race.cef_total_laps = 0;
    race.qualifying.reset();
    race.endurance.prepareSessionStart();
    if (race.endurance.cars.size === 0) {
      race.endurance.loadCars(enduranceCars);
    }
    race.clearDrivers();
    race.syncEnduranceCarsToDrivers();
  } else {
    race.endurance.active = false;
    race.qualifying.reset();
    if (mode === "qualifying") {
      race.qualifying.activate();
    }
    reloadStandardDrivers(state, dbDrivers);
  }

  state.broadcastState();
  res.json({ status: "ok", session_mode: mode });
}

export function reloadEnduranceCars(_req: Request, res: Response): void {
  const state = getState();
  const race = state.race_control;
  const cars = state.db.getAllEnduranceCars();
  race.endurance.loadCars(cars);
  if (race.is_endurance) {
    race.clearDrivers();
    race.syncEnduranceCarsToDrivers();
  }
  state.broadcastState();
  res.json({ status: "ok", count: cars.length });
}
