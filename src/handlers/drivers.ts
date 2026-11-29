import type { Request, Response } from "express";
import { getState } from "../state.js";
import { bodyRecord, parseIntField, parseStrField } from "./parse.js";

function syncEnduranceGridPos(
  carNumber: number,
  gridPos: number,
): void {
  const state = getState();
  const race = state.race_control;
  const endCar = race.endurance.cars.get(carNumber);
  if (!endCar) return;
  endCar.grid_position = gridPos;
  try {
    state.db.updateEnduranceCar(carNumber, { grid_position: gridPos });
  } catch (err) {
    console.error("[Driver] DB endurance update failed:", err);
  }
  race.endurance.updateStandingsAndGaps(race.track_manager);
}

export function addDriver(req: Request, res: Response): void {
  const state = getState();
  const body = bodyRecord(req);

  const number = parseIntField(body.number);
  const name = parseStrField(body.name);
  if (number === null || !name) {
    res.status(422).json({ detail: "number and name are required" });
    return;
  }

  const team = parseStrField(body.team) ?? "";
  const color = parseStrField(body.color) ?? "#FFFFFF";
  const gridPosRaw = parseIntField(body.grid_position) ?? 0;
  const photoUrl = parseStrField(body.photo_url) ?? "";
  const gridPos = gridPosRaw !== 0 ? gridPosRaw : state.race_control.drivers.size + 1;

  state.race_control.addDriver(number, name, team, color, gridPos, photoUrl);
  try {
    state.db.insertOrUpdateDriver(number, name, team, color, gridPos, photoUrl);
  } catch (err) {
    console.warn("[Driver] Warning: DB persistence failed:", err);
  }

  syncEnduranceGridPos(number, gridPos);
  state.broadcastState();
  res.json({ status: "Driver added", success: true });
}

export function updateDriver(req: Request, res: Response): void {
  const state = getState();
  const body = bodyRecord(req);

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

  race.renumberDriver(number, targetNumber, curName, curTeam, curColor, curGrid, curPhoto);
  try {
    state.db.renumberDriver(number, targetNumber, curName, curTeam, curColor, curGrid, curPhoto);
  } catch (err) {
    console.error("[Driver] DB update failed:", err);
  }

  syncEnduranceGridPos(targetNumber, curGrid);
  state.broadcastState();
  res.json({ status: "Driver updated", success: true });
}

export function getDrivers(_req: Request, res: Response): void {
  res.json(Array.from(getState().race_control.drivers.values()));
}

export function removeDriver(req: Request, res: Response): void {
  const state = getState();
  const number = parseIntField(bodyRecord(req).number);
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
    res.json({
      error: `Failed to load drivers: ${err instanceof Error ? err.message : String(err)}`,
    });
    return;
  }

  let count = dbDrivers.length;
  if (state.race_control.is_endurance) {
    state.race_control.endurance.loadCars(state.db.getAllEnduranceCars());
    state.race_control.clearDrivers();
    state.race_control.syncEnduranceCarsToDrivers();
    count = state.race_control.drivers.size;
  } else {
    state.race_control.clearDrivers();
    for (const d of dbDrivers) {
      state.race_control.addDriver(d.number, d.name, d.team, d.color, d.grid_position, d.photo_url);
    }
  }

  state.broadcastState();
  res.json({ status: "Drivers reloaded from database", count });
}
