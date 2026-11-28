import type { Request, Response } from "express";
import { userToSafeDict } from "../db/database.js";
import { getState } from "../state.js";

function getBodyRecord(req: Request): Record<string, unknown> {
  return req.body && typeof req.body === "object"
    ? (req.body as Record<string, unknown>)
    : {};
}

export function addUser(req: Request, res: Response): void {
  const state = getState();
  const body = getBodyRecord(req);

  const username = typeof body.username === "string" ? body.username : "";
  const password = typeof body.password === "string" ? body.password : "";
  const role = typeof body.role === "string" ? body.role : "";
  const driverName = typeof body.driver_name === "string" ? body.driver_name : "";
  const rawDriverNum = Number.parseInt(String(body.driver_number ?? "0"), 10);
  const driverNumber = Number.isFinite(rawDriverNum) ? rawDriverNum : 0;
  const team = typeof body.team === "string" ? body.team : "";
  const color = typeof body.color === "string" ? body.color : "";

  if (!username || !password || !role) {
    res.status(422).json({ detail: "username, password, and role are required" });
    return;
  }

  try {
    state.db.createUser(username, password, role, driverName, driverNumber, team, color);
    res.json({ status: "User created", success: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    res.json({ status: `Error: ${message}`, success: false });
  }
}

export function getUsers(_req: Request, res: Response): void {
  const state = getState();
  try {
    const users = state.db.getAllUsers();
    res.json(users.map((u) => userToSafeDict(u)));
  } catch {
    res.json([]);
  }
}

export function deleteUser(req: Request, res: Response): void {
  const state = getState();
  const body = getBodyRecord(req);
  const userId = Number.parseInt(String(body.user_id ?? ""), 10);
  if (!Number.isFinite(userId)) {
    res.status(422).json({ detail: "Invalid user_id" });
    return;
  }

  try {
    state.db.deleteUser(userId);
    res.json({ status: "User deleted", success: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    res.json({ status: `Error: ${message}`, success: false });
  }
}
