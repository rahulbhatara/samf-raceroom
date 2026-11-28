import type { Request, Response } from "express";
import { z } from "zod";
import { getSessionUser } from "../auth/middleware.js";
import { normalizeClassDisplay } from "../core/flagManager.js";
import { nowTimestamp } from "../core/raceControl.js";
import { enduranceCarToDict } from "../db/database.js";
import { getState } from "../state.js";

const EnduranceCarInputSchema = z.object({
  car_number: z.coerce.number().int(),
  team_name: z.string().optional(),
  car_class: z.string().optional(),
  color: z.string().optional(),
  driver_1: z.string().optional(),
  driver_2: z.string().optional(),
  driver_3: z.string().optional(),
  grid_position: z.coerce.number().int().optional(),
  driver_1_photo: z.string().optional(),
  driver_2_photo: z.string().optional(),
  driver_3_photo: z.string().optional(),
});

const ManualSwapInputSchema = z.object({
  car_number: z.coerce.number().int(),
  driver_name: z.string().min(1),
});

const SessionModeInputSchema = z.object({
  mode: z.string().min(1),
});

export function getEnduranceCars(_req: Request, res: Response): void {
  const state = getState();
  const cars = state.db.getAllEnduranceCars();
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

  let gridPos = input.grid_position ?? 0;
  if (gridPos <= 0) {
    const existingDriver = state.race_control.drivers.get(input.car_number);
    if (existingDriver && existingDriver.grid_position > 0) {
      gridPos = existingDriver.grid_position;
    }
  }

  const carClass = normalizeClassDisplay(input.car_class || "HYPERCAR");

  state.db.createEnduranceCar({
    car_number: input.car_number,
    team_name: input.team_name || `Team #${input.car_number}`,
    car_class: carClass,
    color: input.color || "#E10600",
    driver_1: input.driver_1 || `Driver #${input.car_number}`,
    driver_2: input.driver_2 || "",
    driver_3: input.driver_3 || "",
    grid_position: gridPos,
    driver_1_photo: input.driver_1_photo || "",
    driver_2_photo: input.driver_2_photo || "",
    driver_3_photo: input.driver_3_photo || "",
  });

  const cars = state.db.getAllEnduranceCars();
  state.race_control.endurance.loadCars(cars);
  state.race_control.syncEnduranceCarsToDrivers();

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

  const targetCarClass =
    input.car_class !== undefined ? normalizeClassDisplay(input.car_class) : undefined;

  const success = state.db.updateEnduranceCar(input.car_number, {
    team_name: input.team_name,
    car_class: targetCarClass,
    color: input.color,
    driver_1: input.driver_1,
    driver_2: input.driver_2,
    driver_3: input.driver_3,
    grid_position: input.grid_position,
    driver_1_photo: input.driver_1_photo,
    driver_2_photo: input.driver_2_photo,
    driver_3_photo: input.driver_3_photo,
  });

  if (!success) {
    res.status(404).json({ error: `Car #${input.car_number} not found` });
    return;
  }

  const cars = state.db.getAllEnduranceCars();
  if (input.grid_position && state.race_control.drivers.has(input.car_number)) {
    const drv = state.race_control.drivers.get(input.car_number);
    if (drv) {
      drv.grid_position = input.grid_position;
    }
  }
  state.race_control.endurance.loadCars(cars);
  state.race_control.syncEnduranceCarsToDrivers();

  state.broadcastState();
  res.json({ status: "ok", message: `Car #${input.car_number} updated` });
}

export function deleteEnduranceCar(req: Request, res: Response): void {
  const state = getState();
  const body = (req.body ?? {}) as Record<string, unknown>;
  const rawCarNumber = body.car_number;
  const carNumber = Number.parseInt(String(rawCarNumber ?? "0"), 10);

  if (!Number.isFinite(carNumber) || carNumber <= 0) {
    res.status(400).json({ error: "Invalid car_number" });
    return;
  }

  state.db.deleteEnduranceCar(carNumber);

  const cars = state.db.getAllEnduranceCars();
  state.race_control.endurance.loadCars(cars);
  state.race_control.removeDriver(carNumber);
  state.race_control.syncEnduranceCarsToDrivers();

  state.broadcastState();
  res.json({ status: "ok", message: `Car #${carNumber} deleted` });
}

export function clearEnduranceCars(_req: Request, res: Response): void {
  const state = getState();
  state.db.clearEnduranceCars();

  for (const cNum of Array.from(state.race_control.endurance.cars.keys())) {
    state.race_control.removeDriver(cNum);
  }
  state.race_control.endurance.loadCars([]);
  state.race_control.rebuildNameCache();

  state.broadcastState();
  res.json({ status: "ok", message: "All endurance cars cleared" });
}

export function manualDriverSwap(req: Request, res: Response): void {
  const parsed = ManualSwapInputSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(422).json({ detail: parsed.error.issues });
    return;
  }

  const input = parsed.data;
  const state = getState();
  const swapped = state.race_control.endurance.manualDriverSwap(
    input.car_number,
    input.driver_name,
    state.race_control.lap_timing,
    nowTimestamp(),
  );

  if (!swapped) {
    res.status(404).json({ error: `Car #${input.car_number} not found` });
    return;
  }

  state.race_control.syncEnduranceCarsToDrivers();
  state.broadcastState();
  res.json({ status: "ok", message: `Driver swapped to ${input.driver_name}` });
}

export function setSessionMode(req: Request, res: Response): void {
  // Only allow localhost bypass for direct loopback connections without reverse-proxy forwarding
  const remoteAddr = req.socket.remoteAddress ?? "";
  const hasForwardedFor = Boolean(req.headers["x-forwarded-for"]);
  const isLocalhost =
    !hasForwardedFor &&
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

  const state = getState();
  const mode = parsed.data.mode.toLowerCase().trim();
  if (mode !== "sprint" && mode !== "qualifying" && mode !== "endurance") {
    res.status(400).json({ error: "Invalid mode. Choose sprint, qualifying, or endurance" });
    return;
  }

  const enduranceCars = state.db.getAllEnduranceCars();
  const dbDrivers = state.db.getAllDrivers();

  state.race_control.session_mode = mode;

  if (mode === "endurance") {
    state.race_control.cef_total_laps = 0;
    state.race_control.qualifying.reset();
    state.race_control.flags.checkered_flag = false;
    state.race_control.endurance.prepareSessionStart();
    if (state.race_control.endurance.cars.size === 0) {
      state.race_control.endurance.loadCars(enduranceCars);
    }
    state.race_control.clearDrivers();
    state.race_control.syncEnduranceCarsToDrivers();
  } else if (mode === "qualifying") {
    state.race_control.endurance.active = false;
    state.race_control.flags.checkered_flag = false;
    state.race_control.qualifying.reset();
    state.race_control.qualifying.activate();
    if (dbDrivers.length > 0) {
      state.race_control.drivers.clear();
      for (const d of dbDrivers) {
        state.race_control.addDriver(
          d.number,
          d.name,
          d.team,
          d.color,
          d.grid_position,
          d.photo_url,
        );
      }
      state.race_control.rebuildNameCache();
    }
  } else {
    state.race_control.endurance.active = false;
    state.race_control.qualifying.reset();
    state.race_control.flags.checkered_flag = false;
    if (dbDrivers.length > 0) {
      state.race_control.drivers.clear();
      for (const d of dbDrivers) {
        state.race_control.addDriver(
          d.number,
          d.name,
          d.team,
          d.color,
          d.grid_position,
          d.photo_url,
        );
      }
      state.race_control.rebuildNameCache();
    }
  }

  state.broadcastState();
  res.json({ status: "ok", session_mode: mode });
}

export function reloadEnduranceCars(_req: Request, res: Response): void {
  const state = getState();
  const cars = state.db.getAllEnduranceCars();
  state.race_control.endurance.loadCars(cars);
  if (state.race_control.session_mode === "endurance") {
    state.race_control.clearDrivers();
  }
  state.race_control.syncEnduranceCarsToDrivers();
  state.broadcastState();
  res.json({ status: "ok", count: cars.length });
}
