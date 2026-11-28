import type { Request, Response } from "express";
import { getState } from "../state.js";

function parseIntReq(val: unknown): number | null {
  if (val === undefined || val === null || val === "") return null;
  const n = Number(val);
  return Number.isInteger(n) ? n : null;
}

function parseBoolReq(val: unknown): boolean {
  if (typeof val === "boolean") return val;
  const s = String(val ?? "").trim().toLowerCase();
  return s === "true" || s === "1" || s === "yes" || s === "on";
}

export function applyPenalty(req: Request, res: Response): void {
  const state = getState();
  const body = (req.body ?? {}) as Record<string, unknown>;
  const number = parseIntReq(body.number);
  const infringement = typeof body.infringement === "string" ? body.infringement : "";
  const seconds = parseIntReq(body.seconds);

  if (number === null || !infringement || seconds === null) {
    res.status(422).json({ detail: "number, infringement, and seconds are required" });
    return;
  }

  state.race_control.applyPenalty(number, infringement, seconds);
  state.broadcastState();
  res.json({ status: "Penalty applied" });
}

export function giveBackWarning(req: Request, res: Response): void {
  const state = getState();
  const body = (req.body ?? {}) as Record<string, unknown>;
  const number = parseIntReq(body.number);
  if (number === null) {
    res.status(422).json({ detail: "number is required" });
    return;
  }

  state.race_control.setGiveBackWarning(number);
  state.broadcastState();
  res.json({ status: "Give Back warning issued" });
}

export function giveBackToPenalty(req: Request, res: Response): void {
  const state = getState();
  const body = (req.body ?? {}) as Record<string, unknown>;
  const number = parseIntReq(body.number);
  if (number === null) {
    res.status(422).json({ detail: "number is required" });
    return;
  }

  state.race_control.convertGiveBackToPenalty(number);
  state.broadcastState();
  res.json({ status: "Give Back converted to penalty" });
}

export function setBlackFlag(req: Request, res: Response): void {
  const state = getState();
  const body = (req.body ?? {}) as Record<string, unknown>;
  const number = parseIntReq(body.number);
  if (number === null || body.active === undefined) {
    res.status(422).json({ detail: "number and active are required" });
    return;
  }

  state.race_control.setBlackFlag(number, parseBoolReq(body.active));
  state.broadcastState();
  res.json({ status: "Black flag updated" });
}
