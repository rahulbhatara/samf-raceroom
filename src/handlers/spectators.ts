import type { Request, Response } from "express";
import { getState } from "../state.js";
import { bodyRecord, parseIntField } from "./parse.js";

function errMsg(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

export function addSpectator(req: Request, res: Response): void {
  const state = getState();
  const body = bodyRecord(req);
  const token = typeof body.token === "string" ? body.token : "";
  const name = typeof body.name === "string" ? body.name : "";

  try {
    const ticket = state.db.createSpectator(token, name);
    res.json({ status: "Spectator ticket generated", success: true, ticket });
  } catch (err) {
    res.json({ status: `Error: ${errMsg(err)}`, success: false });
  }
}

export function batchAddSpectators(req: Request, res: Response): void {
  const state = getState();
  const body = bodyRecord(req);
  const count = Math.max(1, Math.min(parseIntField(body.count) ?? 5, 100));
  const prefix = typeof body.prefix === "string" ? body.prefix : "";

  try {
    const created = state.db.batchCreateSpectators(count, prefix);
    res.json({
      status: `Generated ${created.length} spectator tickets`,
      success: true,
      tickets: created,
    });
  } catch (err) {
    res.json({ status: `Error: ${errMsg(err)}`, success: false });
  }
}

export function getSpectators(_req: Request, res: Response): void {
  try {
    res.json(getState().db.getAllSpectators());
  } catch {
    res.json([]);
  }
}

export function deleteSpectator(req: Request, res: Response): void {
  const spectatorId = parseIntField(bodyRecord(req).spectator_id);
  if (spectatorId === null) {
    res.status(422).json({ detail: "Invalid spectator_id" });
    return;
  }

  try {
    getState().db.deleteSpectator(spectatorId);
    res.json({ status: "Spectator deleted", success: true });
  } catch (err) {
    res.json({ status: `Error: ${errMsg(err)}`, success: false });
  }
}

export function getChats(_req: Request, res: Response): void {
  try {
    res.json(getState().db.getChatHistory(100));
  } catch {
    res.json([]);
  }
}

export function deleteChat(req: Request, res: Response): void {
  const state = getState();
  const chatId = parseIntField(bodyRecord(req).chat_id);
  if (chatId === null) {
    res.status(422).json({ detail: "Invalid chat_id" });
    return;
  }

  try {
    if (state.db.deleteChatMessage(chatId)) {
      state.broadcastEvent({ type: "chat_deleted", id: chatId });
      res.json({ status: "Chat message deleted", success: true });
      return;
    }
    res.json({ status: "Error: Chat message not found", success: false });
  } catch (err) {
    res.json({ status: `Error: ${errMsg(err)}`, success: false });
  }
}

export function clearAllChats(_req: Request, res: Response): void {
  const state = getState();
  try {
    const count = state.db.clearAllChats();
    state.broadcastEvent({ type: "chat_cleared" });
    res.json({
      status: `Successfully cleared all chats (${count} messages deleted)`,
      success: true,
    });
  } catch (err) {
    res.json({ status: `Error: ${errMsg(err)}`, success: false });
  }
}

export function clearUserChats(req: Request, res: Response): void {
  const state = getState();
  const body = bodyRecord(req);
  const sender = typeof body.sender === "string" ? body.sender.trim() : "";

  if (!sender) {
    res.json({ status: "Error: Sender cannot be empty", success: false });
    return;
  }

  try {
    const count = state.db.clearUserChats(sender);
    state.broadcastEvent({ type: "user_chat_cleared", sender });
    res.json({
      status: `Successfully cleared chats for user '${sender}' (${count} messages deleted)`,
      success: true,
    });
  } catch (err) {
    res.json({ status: `Error: ${errMsg(err)}`, success: false });
  }
}
