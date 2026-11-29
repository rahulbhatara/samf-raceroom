import type { Request, Response } from "express";
import { getState } from "../state.js";
import { bodyRecord, parseBoolField, parseIntField } from "./parse.js";

export function applyPenalty(req: Request, res: Response): void {
  const state = getState();
  const body = bodyRecord(req);
  const number = parseIntField(body.number);
  const infringement = typeof body.infringement === "string" ? body.infringement.trim() : "";
  const seconds = parseIntField(body.seconds);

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
  const number = parseIntField(bodyRecord(req).number);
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
  const number = parseIntField(bodyRecord(req).number);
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
  const body = bodyRecord(req);
  const number = parseIntField(body.number);
  if (number === null || body.active === undefined) {
    res.status(422).json({ detail: "number and active are required" });
    return;
  }

  state.race_control.setBlackFlag(number, parseBoolField(body.active) ?? false);
  state.broadcastState();
  res.json({ status: "Black flag updated" });
}
