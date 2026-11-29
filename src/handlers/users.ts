import type { Request, Response } from "express";
import { userToSafeDict } from "../db/database.js";
import { getState } from "../state.js";
import { bodyRecord, parseIntField } from "./parse.js";

const VALID_ROLES = new Set(["admin", "driver"]);

export function addUser(req: Request, res: Response): void {
  const state = getState();
  const body = bodyRecord(req);

  const username = typeof body.username === "string" ? body.username.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";
  const role = typeof body.role === "string" ? body.role.trim().toLowerCase() : "";
  const driverName = typeof body.driver_name === "string" ? body.driver_name.trim() : "";
  const driverNumber = parseIntField(body.driver_number) ?? 0;
  const team = typeof body.team === "string" ? body.team.trim() : "";
  const color = typeof body.color === "string" ? body.color.trim() : "";

  if (!username || !password || !role) {
    res.status(422).json({ detail: "username, password, and role are required" });
    return;
  }
  if (!VALID_ROLES.has(role)) {
    res.status(422).json({ detail: "role must be 'admin' or 'driver'" });
    return;
  }

  try {
    state.db.createUser(username, password, role, driverName, driverNumber, team, color);
    res.json({ status: "User created", success: true });
  } catch (err) {
    res.json({
      status: `Error: ${err instanceof Error ? err.message : String(err)}`,
      success: false,
    });
  }
}

export function getUsers(_req: Request, res: Response): void {
  try {
    res.json(getState().db.getAllUsers().map((u) => userToSafeDict(u)));
  } catch {
    res.json([]);
  }
}

export function deleteUser(req: Request, res: Response): void {
  const state = getState();
  const userId = parseIntField(bodyRecord(req).user_id);
  if (userId === null) {
    res.status(422).json({ detail: "Invalid user_id" });
    return;
  }

  try {
    state.db.deleteUser(userId);
    // Revoke any active sessions owned by the deleted user immediately.
    for (const [sid, sess] of state.sessions.entries()) {
      if (sess.user_id === userId) state.sessions.delete(sid);
    }
    res.json({ status: "User deleted", success: true });
  } catch (err) {
    res.json({
      status: `Error: ${err instanceof Error ? err.message : String(err)}`,
      success: false,
    });
  }
}
