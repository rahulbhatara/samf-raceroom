import crypto from "node:crypto";
import type { IncomingMessage } from "node:http";
import WebSocket, { type RawData } from "ws";
import { SESSION_COOKIE_NAME } from "../auth/middleware.js";
import type { ScoreboardEntryInput } from "../core/enduranceEngine.js";
import { nowTimestamp } from "../core/raceControl.js";
import { TelemetryInputSchema } from "../models/telemetry.js";
import { Client, isValidRole, type ClientRole } from "../realtime.js";
import { getState, type AppState } from "../state.js";

const TELEMETRY_KEYS = ["speed_mps", "odometer_miles", "rpm", "gear"] as const;
const CHAT_COOLDOWN_SECS = 10.0;
const CHAT_MAX_LEN = 280;

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

function rawDataToString(data: RawData): string {
  if (typeof data === "string") return data;
  if (Buffer.isBuffer(data)) return data.toString("utf-8");
  if (Array.isArray(data)) return Buffer.concat(data).toString("utf-8");
  return Buffer.from(data).toString("utf-8");
}

function claimDriver(state: AppState, client: Client, ws: WebSocket, driverId: number): void {
  if (client.driver_id !== null && client.driver_id > 0 && client.driver_id !== driverId) {
    if (state.driver_websockets.get(client.driver_id) === ws) {
      state.driver_websockets.delete(client.driver_id);
      state.driver_clients.delete(client.driver_id);
    }
    state.removeOnlineDriver(client.driver_id);
  }

  const oldWs = state.driver_websockets.get(driverId);
  const oldClient = state.driver_clients.get(driverId);

  state.driver_websockets.set(driverId, ws);
  state.driver_clients.set(driverId, client);

  if (client.driver_id !== driverId) {
    state.addOnlineDriver(driverId);
  }
  client.driver_id = driverId;

  const info = state.debug_connections.get(client.conn_id);
  if (info) info.driver_id = driverId;

  if (oldClient && oldClient !== client) {
    state.broadcaster.unregister(oldClient);
  }
  if (oldWs && oldWs !== ws) {
    try {
      oldWs.close(1000, "Replaced by new driver connection");
    } catch {
      // ignore
    }
  }
  state.broadcaster.markDirty();
}

interface SenderContext {
  spectator: boolean;
  name: string | null;
  admin: string | null;
  sessionDriver: number | null;
}

function handleChat(
  state: AppState,
  client: Client,
  data: Record<string, unknown>,
  senderCtx: SenderContext,
): void {
  const rawMsg = typeof data.message === "string" ? data.message : String(data.message ?? "");
  const msg = rawMsg.trim().slice(0, CHAT_MAX_LEN);
  if (!msg) return;

  let senderName: string | null = null;
  if (senderCtx.spectator) {
    senderName = senderCtx.name || "Spectator";
  } else if (senderCtx.admin) {
    senderName = `[Admin] ${senderCtx.admin}`;
  } else if (senderCtx.sessionDriver) {
    const drv = state.race_control.drivers.get(senderCtx.sessionDriver);
    senderName = drv ? drv.name : `Driver #${senderCtx.sessionDriver}`;
  }

  if (!senderName) {
    client.pushEvent(
      JSON.stringify({ type: "error", message: "Anda tidak memiliki izin untuk mengirim chat!" }),
    );
    return;
  }

  const now = nowTimestamp();
  const lastSent = state.chat_cooldowns.get(senderName) ?? 0.0;
  if (now - lastSent < CHAT_COOLDOWN_SECS) {
    const remaining = Math.trunc(CHAT_COOLDOWN_SECS - (now - lastSent)) + 1;
    client.pushEvent(
      JSON.stringify({
        type: "error",
        message: `Tunggu ${remaining} detik sebelum mengirim pesan lagi.`,
      }),
    );
    return;
  }

  if (state.chat_cooldowns.size > 500) {
    for (const [k, ts] of state.chat_cooldowns.entries()) {
      if (now - ts >= CHAT_COOLDOWN_SECS) state.chat_cooldowns.delete(k);
    }
  }
  state.chat_cooldowns.set(senderName, now);

  const chatId = state.db.saveChatMessage(senderName, msg, now);
  const color = state.db.getSenderColor(senderName);
  state.broadcastEvent({
    type: "chat",
    id: chatId,
    sender: senderName,
    message: msg,
    color,
    timestamp: now,
  });
}

export function canClientClaimDriver(role: ClientRole, isSpectator: boolean): boolean {
  return role === "hud" && !isSpectator;
}

export function handleMainWebSocket(ws: WebSocket, req: IncomingMessage): void {
  const state = getState();
  const ip = req.socket.remoteAddress || "unknown";

  if (state.blocked_ips.has(ip)) {
    ws.close(1008, "Access Denied");
    return;
  }

  const url = new URL(req.url ?? "/ws", "http://localhost");
  const driverIdParam = url.searchParams.get("driver_id");
  const parsedDriverId =
    driverIdParam !== null && driverIdParam.trim() !== "" ? Number(driverIdParam) : null;
  const driverId =
    parsedDriverId !== null && Number.isInteger(parsedDriverId) && parsedDriverId > 0
      ? parsedDriverId
      : null;

  const name = url.searchParams.get("name");
  const token = url.searchParams.get("token");
  const roleParam = url.searchParams.get("role") ?? undefined;
  const tabId = url.searchParams.get("tab_id");

  let isSpectator = false;
  if (token !== null) {
    if (!state.db.validateSpectator(name ?? "", token)) {
      ws.close(1008, "Invalid Spectator Credentials");
      return;
    }
    isSpectator = true;
  }

  let sessionDriver: number | null = null;
  let adminUsername: string | null = null;
  const sessionCookie = parseCookies(req.headers.cookie)[SESSION_COOKIE_NAME];
  if (sessionCookie) {
    const user = state.sessions.get(sessionCookie);
    if (user) {
      if (user.isExpired()) {
        state.sessions.delete(sessionCookie);
      } else {
        sessionDriver = user.driver_number > 0 ? user.driver_number : null;
        if (user.role === "admin") adminUsername = user.username;
      }
    }
  }

  let resolvedDriver: number | null = null;
  if (driverId !== null && !isSpectator) {
    resolvedDriver = driverId;
  } else if (roleParam === "hud" && name && !isSpectator) {
    resolvedDriver = state.race_control.resolveDriverByName(name);
  }

  let role: ClientRole = isValidRole(roleParam)
    ? roleParam
    : resolvedDriver !== null
      ? "hud"
      : adminUsername && !isSpectator
        ? "dash"
        : "board";

  if (role === "dash" && !adminUsername) role = "board";
  if (role === "hud" && resolvedDriver === null && sessionDriver !== null && !isSpectator) {
    resolvedDriver = sessionDriver;
  }

  const connId = crypto.randomUUID();
  const client = new Client(ws, role, null, ip, connId);

  let cleanedUp = false;
  const cleanup = (): void => {
    if (cleanedUp) return;
    cleanedUp = true;
    state.broadcaster.unregister(client);
    state.debug_connections.delete(connId);
    if (tabId && state.tab_websockets.get(tabId) === ws) {
      state.tab_websockets.delete(tabId);
      state.tab_clients.delete(tabId);
    }
    if (client.driver_id !== null) {
      if (state.driver_websockets.get(client.driver_id) === ws) {
        state.driver_websockets.delete(client.driver_id);
        state.driver_clients.delete(client.driver_id);
      }
      state.removeOnlineDriver(client.driver_id);
    }
    if (adminUsername) state.removeOnlineAdmin(adminUsername);
    state.broadcaster.markDirty();
  };

  // Register lifecycle handlers before mutating state or sending initial frames so early closes never leak.
  ws.on("close", cleanup);
  ws.on("error", (err) => {
    console.error(`[WS] Connection error (${ip}):`, err.message);
    cleanup();
  });

  if (tabId) {
    const oldTabWs = state.tab_websockets.get(tabId);
    const oldTabClient = state.tab_clients.get(tabId);
    state.tab_websockets.set(tabId, ws);
    state.tab_clients.set(tabId, client);
    if (oldTabClient && oldTabClient !== client) state.broadcaster.unregister(oldTabClient);
    if (oldTabWs && oldTabWs !== ws) {
      try {
        oldTabWs.close(1000, "Replaced by new tab navigation");
      } catch {
        // ignore
      }
    }
  }

  state.debug_connections.set(connId, {
    id: connId,
    ip,
    driver_id: null,
    connected_at: nowTimestamp(),
  });

  if (adminUsername) state.addOnlineAdmin(adminUsername);
  if (resolvedDriver !== null && canClientClaimDriver(role, isSpectator)) {
    claimDriver(state, client, ws, resolvedDriver);
  }

  if (ws.readyState === WebSocket.OPEN) {
    try {
      ws.send(state.broadcaster.buildInitial(client));
    } catch {
      cleanup();
      return;
    }

    if (role === "board" || role === "dash") {
      try {
        const history = state.db.getChatHistory(50);
        if (history.length > 0 && ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: "chat_history", messages: history }));
        }
      } catch (err) {
        console.error("[WS] Error sending chat history:", err);
      }
    }
  } else {
    cleanup();
    return;
  }

  state.broadcaster.register(client);
  state.broadcaster.markDirty();

  const senderCtx: SenderContext = {
    spectator: isSpectator,
    name,
    admin: adminUsername,
    sessionDriver,
  };

  ws.on("message", (raw: RawData) => {
    if (state.blocked_ips.has(ip)) {
      ws.close(1008, "Access Denied");
      return;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(rawDataToString(raw));
    } catch {
      return;
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return;

    const data = parsed as Record<string, unknown>;
    const kind = data.t ?? data.type;

    if (kind === "chat") {
      handleChat(state, client, data, senderCtx);
      return;
    }

    if (kind === "ping") {
      client.pushEvent(JSON.stringify({ type: "pong", ts: nowTimestamp(), id: data.id ?? null }));
      return;
    }

    // Only HUD connections (non-spectator) may claim a driver slot or ingest live vehicle telemetry.
    if (!canClientClaimDriver(client.role, isSpectator)) {
      return;
    }

    if (kind === "hello") {
      let newId =
        typeof data.driver_id === "number" && Number.isInteger(data.driver_id) && data.driver_id > 0
          ? data.driver_id
          : null;
      if (newId === null && typeof data.name === "string" && data.name.trim()) {
        newId = state.race_control.resolveDriverByName(data.name);
      }
      if (newId !== null && newId > 0 && newId !== client.driver_id) {
        claimDriver(state, client, ws, newId);
      }
      return;
    }

    const isTel = kind === "tel" || TELEMETRY_KEYS.some((k) => k in data);
    if (isTel) {
      let did = client.driver_id;
      if (!did && typeof data.driver_id === "number" && Number.isInteger(data.driver_id) && data.driver_id > 0) {
        claimDriver(state, client, ws, data.driver_id);
        did = data.driver_id;
      }
      if (!did) return;

      const parsedTel = TelemetryInputSchema.safeParse(data);
      if (!parsedTel.success) return;

      const flagChanged = state.race_control.processTelemetry({ ...parsedTel.data, driver_id: did });
      state.broadcaster.markLive();
      if (flagChanged) state.broadcaster.markDirty(undefined, true);
    }
  });
}

export function parseCefPayload(data: Record<string, unknown>): {
  setTime: number | null;
  scoreboard: ScoreboardEntryInput[];
  totalLaps: number;
} {
  const setTimeRaw = data.set_time ?? data.setTime ?? data.seconds ?? data.time;
  const setTimeNum = setTimeRaw !== undefined && setTimeRaw !== null ? Number(setTimeRaw) : Number.NaN;
  const setTime = Number.isFinite(setTimeNum) ? setTimeNum : null;

  const scoreboard = Array.isArray(data.scoreboard)
    ? (data.scoreboard as ScoreboardEntryInput[])
    : [];

  const totalParsed = Number(data.total_laps ?? data.totalLaps ?? data.setLap ?? data.set_lap ?? 0);
  const totalLaps = Number.isFinite(totalParsed) ? Math.trunc(totalParsed) : 0;

  return { setTime, scoreboard, totalLaps };
}

export function ingestScoreboard(
  state: AppState,
  rawKey: string,
  scoreboard: ScoreboardEntryInput[],
  setTime: number | null,
  totalLaps: number,
): boolean {
  const digest = crypto.createHash("sha256").update(rawKey, "utf-8").digest("hex");
  if (digest === state.last_cef_payload) return false;
  state.last_cef_payload = digest;

  const changed = state.race_control.processScoreboardEntries(scoreboard, setTime, totalLaps);
  if (state.race_control.race_elapsed_secs > 0) {
    state.last_cef_time = state.race_control.race_elapsed_secs;
  } else if (setTime !== null && setTime >= 0.0) {
    state.last_cef_time = setTime;
  }

  state.broadcaster.markLive();
  state.broadcaster.markDirty(undefined, changed);
  return true;
}

export function handleCefWebSocket(ws: WebSocket): void {
  const state = getState();

  ws.on("message", (raw: RawData) => {
    const text = rawDataToString(raw);
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      return;
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return;

    const { setTime, scoreboard, totalLaps } = parseCefPayload(parsed as Record<string, unknown>);
    try {
      ingestScoreboard(state, text, scoreboard, setTime, totalLaps);
    } catch (err) {
      console.error("[WS_CEF] ingest error:", err);
    }
  });

  ws.on("error", (err) => {
    console.error("[WS_CEF] Connection error:", err.message);
  });
}
