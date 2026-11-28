import type { Request, Response } from "express";
import { getState } from "../state.js";

function parseIntField(val: unknown): number | null {
  if (val === undefined || val === null || val === "") return null;
  const n = Number(val);
  return Number.isInteger(n) ? n : null;
}

function parseStrField(val: unknown): string | undefined {
  if (val === undefined || val === null) return undefined;
  return String(val);
}

export function addDriver(req: Request, res: Response): void {
  const state = getState();
  const body = (req.body ?? {}) as Record<string, unknown>;

  const number = parseIntField(body.number);
  const name = parseStrField(body.name);
  if (number === null || !name) {
    res.status(422).json({ detail: "number and name are required" });
    return;
  }

  const team = parseStrField(body.team) ?? "";
  const color = parseStrField(body.color) ?? "#FFFFFF";
  const gridPositionRaw = parseIntField(body.grid_position) ?? 0;
  const photoUrl = parseStrField(body.photo_url) ?? "";

  const race = state.race_control;
  const gridPos = gridPositionRaw !== 0 ? gridPositionRaw : race.drivers.size + 1;
  race.addDriver(number, name, team, color, gridPos, photoUrl);

  try {
    state.db.insertOrUpdateDriver(number, name, team, color, gridPos, photoUrl);
  } catch (err) {
    console.warn("[Driver] Warning: DB persistence failed:", err);
  }

  const endCar = race.endurance.cars.get(number);
  if (endCar) {
    endCar.grid_position = gridPos;
    try {
      state.db.updateEnduranceCar(number, { grid_position: gridPos });
    } catch {
      // ignore
    }
    race.endurance.updateStandingsAndGaps(race.track_manager);
  }

  state.broadcastState();
  res.json({ status: "Driver added", success: true });
}

export function updateDriver(req: Request, res: Response): void {
  const state = getState();
  const body = (req.body ?? {}) as Record<string, unknown>;

  const number = parseIntField(body.number);
  if (number === null) {
    res.status(422).json({ detail: "number is required" });
    return;
  }

  const race = state.race_control;
  const driver = race.drivers.get(number);
  if (!driver) {
    res.status(404).json({ error: `Driver #${number} not found` });
    return;
  }

  const curName = parseStrField(body.name) ?? driver.name;
  const curTeam = parseStrField(body.team) ?? driver.team;
  const curColor = parseStrField(body.color) ?? driver.color;
  const curGrid = parseIntField(body.grid_position) ?? driver.grid_position;
  const curPhoto = parseStrField(body.photo_url) ?? driver.photo_url;
  const targetNumber = parseIntField(body.new_number) ?? number;

  if (targetNumber !== number && race.drivers.has(targetNumber)) {
    res.status(400).json({ error: `Car #${targetNumber} already exists` });
    return;
  }

  if (targetNumber !== number) {
    // Preserve penalty records, flags, and live telemetry when renumbering a driver (Fix #13)
    const savedTelem = race.drivers_telemetry.get(number);
    const savedPenalties = [...driver.penalty_log];
    const savedTotalPenalty = driver.total_penalty_seconds;
    const savedBlueFlag = driver.blue_flag;
    const savedBlackFlag = driver.black_flag;
    const savedGiveBack = {
      warning: driver.give_back_warning,
      timestamp: driver.give_back_timestamp,
      target: driver.give_back_target_number,
      remaining: driver.give_back_remaining_seconds,
    };

    race.removeDriver(number);
    race.addDriver(targetNumber, curName, curTeam, curColor, curGrid, curPhoto);

    const renamed = race.drivers.get(targetNumber);
    if (renamed) {
      renamed.total_penalty_seconds = savedTotalPenalty;
      renamed.penalty_log = savedPenalties;
      renamed.blue_flag = savedBlueFlag;
      renamed.black_flag = savedBlackFlag;
      renamed.give_back_warning = savedGiveBack.warning;
      renamed.give_back_timestamp = savedGiveBack.timestamp;
      renamed.give_back_target_number = savedGiveBack.target;
      renamed.give_back_remaining_seconds = savedGiveBack.remaining;
    }
    if (savedTelem) {
      race.drivers_telemetry.set(targetNumber, savedTelem);
    }

    try {
      state.db.deleteDriverByNumber(number);
      state.db.insertOrUpdateDriver(
        targetNumber,
        curName,
        curTeam,
        curColor,
        curGrid,
        curPhoto,
      );
    } catch (err) {
      console.error("[Driver] DB update failed:", err);
    }
  } else {
    const nameChanged = driver.name !== curName;
    driver.name = curName;
    driver.team = curTeam;
    driver.color = curColor;
    driver.grid_position = curGrid;
    driver.photo_url = curPhoto;
    if (nameChanged) {
      race.rebuildNameCache();
    }
    try {
      state.db.insertOrUpdateDriver(number, curName, curTeam, curColor, curGrid, curPhoto);
    } catch (err) {
      console.error("[Driver] DB update failed:", err);
    }
  }

  const endCar = race.endurance.cars.get(targetNumber);
  if (endCar) {
    endCar.grid_position = curGrid;
    try {
      state.db.updateEnduranceCar(targetNumber, { grid_position: curGrid });
    } catch (err) {
      console.error("[Driver] DB endurance update failed:", err);
    }
    race.endurance.updateStandingsAndGaps(race.track_manager);
  }

  state.broadcastState();
  res.json({ status: "Driver updated", success: true });
}

export function getDrivers(_req: Request, res: Response): void {
  const state = getState();
  res.json(Array.from(state.race_control.drivers.values()));
}

export function removeDriver(req: Request, res: Response): void {
  const state = getState();
  const body = (req.body ?? {}) as Record<string, unknown>;
  const number = parseIntField(body.number);
  if (number === null) {
    res.status(422).json({ detail: "number is required" });
    return;
  }

  state.race_control.removeDriver(number);
  try {
    state.db.deleteDriverByNumber(number);
  } catch (err) {
    console.error("[Driver] DB removal failed:", err);
  }

  state.broadcastState();
  res.json({ status: "Driver removed", success: true });
}

export function clearDrivers(_req: Request, res: Response): void {
  const state = getState();
  try {
    state.db.clearDrivers();
  } catch (err) {
    res.json({ error: `Database error: ${err instanceof Error ? err.message : String(err)}` });
    return;
  }

  state.race_control.clearDrivers();
  state.broadcastState();
  res.json({ status: "All drivers cleared" });
}

export function reloadDriversFromDb(_req: Request, res: Response): void {
  const state = getState();
  let dbDrivers;
  try {
    dbDrivers = state.db.getAllDrivers();
  } catch (err) {
    res.json({ error: `Failed to load drivers: ${err instanceof Error ? err.message : String(err)}` });
    return;
  }

  let count = dbDrivers.length;
  if (state.race_control.session_mode === "endurance") {
    const dbEnduranceCars = state.db.getAllEnduranceCars();
    state.race_control.endurance.loadCars(dbEnduranceCars);
    state.race_control.clearDrivers();
    state.race_control.syncEnduranceCarsToDrivers();
    count = state.race_control.drivers.size;
  } else {
    state.race_control.clearDrivers();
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
  }

  state.broadcastState();
  res.json({ status: "Drivers reloaded from database", count });
}
