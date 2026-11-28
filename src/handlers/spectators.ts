import type { Request, Response } from "express";
import { getState } from "../state.js";

function getBodyRecord(req: Request): Record<string, unknown> {
  return req.body && typeof req.body === "object"
    ? (req.body as Record<string, unknown>)
    : {};
}

export function addSpectator(req: Request, res: Response): void {
  const state = getState();
  const body = getBodyRecord(req);
  const token = typeof body.token === "string" ? body.token : "";
  const name = typeof body.name === "string" ? body.name : "";

  try {
    const ticket = state.db.createSpectator(token, name);
    res.json({ status: "Spectator ticket generated", success: true, ticket });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    res.json({ status: `Error: ${message}`, success: false });
  }
}

export function batchAddSpectators(req: Request, res: Response): void {
  const state = getState();
  const body = getBodyRecord(req);
  const rawCount = Number.parseInt(String(body.count ?? "5"), 10);
  const count = Math.max(1, Math.min(Number.isFinite(rawCount) ? rawCount : 5, 100));
  const prefix = typeof body.prefix === "string" ? body.prefix : "";

  try {
    const created = state.db.batchCreateSpectators(count, prefix);
    res.json({
      status: `Generated ${created.length} spectator tickets`,
      success: true,
      tickets: created,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    res.json({ status: `Error: ${message}`, success: false });
  }
}

export function getSpectators(_req: Request, res: Response): void {
  const state = getState();
  try {
    res.json(state.db.getAllSpectators());
  } catch {
    res.json([]);
  }
}

export function deleteSpectator(req: Request, res: Response): void {
  const state = getState();
  const body = getBodyRecord(req);
  const spectatorId = Number.parseInt(String(body.spectator_id ?? ""), 10);
  if (!Number.isFinite(spectatorId)) {
    res.status(422).json({ detail: "Invalid spectator_id" });
    return;
  }

  try {
    state.db.deleteSpectator(spectatorId);
    res.json({ status: "Spectator deleted", success: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    res.json({ status: `Error: ${message}`, success: false });
  }
}

export function getChats(_req: Request, res: Response): void {
  const state = getState();
  try {
    res.json(state.db.getChatHistory(100));
  } catch {
    res.json([]);
  }
}

export function deleteChat(req: Request, res: Response): void {
  const state = getState();
  const body = getBodyRecord(req);
  const chatId = Number.parseInt(String(body.chat_id ?? ""), 10);
  if (!Number.isFinite(chatId)) {
    res.status(422).json({ detail: "Invalid chat_id" });
    return;
  }

  try {
    const success = state.db.deleteChatMessage(chatId);
    if (success) {
      state.broadcastEvent({
        type: "chat_deleted",
        id: chatId,
      });
      res.json({ status: "Chat message deleted", success: true });
      return;
    }
    res.json({ status: "Error: Chat message not found", success: false });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    res.json({ status: `Error: ${message}`, success: false });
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
    const message = err instanceof Error ? err.message : String(err);
    res.json({ status: `Error: ${message}`, success: false });
  }
}

export function clearUserChats(req: Request, res: Response): void {
  const state = getState();
  const body = getBodyRecord(req);
  const sender = typeof body.sender === "string" ? body.sender.trim() : "";

  if (!sender) {
    res.json({ status: "Error: Sender cannot be empty", success: false });
    return;
  }

  try {
    const count = state.db.clearUserChats(sender);
    state.broadcastEvent({
      type: "user_chat_cleared",
      sender,
    });
    res.json({
      status: `Successfully cleared chats for user '${sender}' (${count} messages deleted)`,
      success: true,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    res.json({ status: `Error: ${message}`, success: false });
  }
}
