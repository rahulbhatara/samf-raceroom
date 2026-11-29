import WebSocket from "ws";
import type { AppState } from "./state.js";

export type ClientRole = "dash" | "board" | "hud" | "live";
export const ROLES: readonly ClientRole[] = ["dash", "board", "hud", "live"] as const;

export function isValidRole(value: string | undefined): value is ClientRole {
  return value === "dash" || value === "board" || value === "hud" || value === "live";
}

const TICK_MS = 50;
const FLAG_MONITOR_SECS = 0.1;
const STATE_MIN_INTERVAL: Record<ClientRole, number> = {
  dash: 0.25,
  board: 0.1,
  live: 0.1,
  hud: 0.05,
};
const HEARTBEAT_SECS = 2.0;
const PERIODIC_REFRESH_SECS = 1.0;
const LIVE_FRAME_SECS = 0.1;
const MAX_EVENTS_QUEUE = 200;
const MAX_BUFFERED_BYTES = 1024 * 1024; // 1 MB backpressure guard
const BACKPRESSURE_RETRY_MS = 50;

function monoNowSecs(): number {
  return Number(process.hrtime.bigint()) / 1e9;
}

export class Client {
  readonly ws: WebSocket;
  role: ClientRole;
  driver_id: number | null;
  readonly ip: string;
  readonly conn_id: string;

  private slots = new Map<string, string>();
  private events: string[] = [];
  private flushing = false;
  private backpressureTimer: NodeJS.Timeout | null = null;
  last_body = new Map<string, string>();
  last_sent_at = new Map<string, number>();
  closed = false;

  constructor(
    ws: WebSocket,
    role: ClientRole,
    driverId: number | null,
    ip: string,
    connId: string,
  ) {
    this.ws = ws;
    this.role = role;
    this.driver_id = driverId;
    this.ip = ip;
    this.conn_id = connId;
  }

  close(): void {
    this.closed = true;
    if (this.backpressureTimer !== null) {
      clearTimeout(this.backpressureTimer);
      this.backpressureTimer = null;
    }
    this.slots.clear();
    this.events.length = 0;
  }

  offer(stream: string, message: string): void {
    if (this.closed || this.ws.readyState !== WebSocket.OPEN) return;
    this.slots.set(stream, message);
    this.scheduleFlush();
  }

  pushEvent(message: string): void {
    if (this.closed || this.ws.readyState !== WebSocket.OPEN) return;
    if (this.events.length >= MAX_EVENTS_QUEUE) {
      this.events.shift();
    }
    this.events.push(message);
    this.scheduleFlush();
  }

  private scheduleFlush(): void {
    if (this.flushing || this.closed) return;
    this.flushing = true;
    queueMicrotask(() => this.flush());
  }

  private flush(): void {
    this.flushing = false;
    if (this.closed || this.ws.readyState !== WebSocket.OPEN) {
      this.close();
      return;
    }

    if (this.ws.bufferedAmount > MAX_BUFFERED_BYTES) {
      this.slots.clear();
      if (this.events.length > 0 && this.backpressureTimer === null) {
        this.backpressureTimer = setTimeout(() => {
          this.backpressureTimer = null;
          this.flush();
        }, BACKPRESSURE_RETRY_MS);
      }
      return;
    }

    const onSendError = (err?: Error): void => {
      if (err) this.close();
    };

    try {
      while (this.events.length > 0) {
        this.ws.send(this.events.shift()!, onSendError);
      }
      if (this.slots.size > 0) {
        const pending = Array.from(this.slots.values());
        this.slots.clear();
        for (const msg of pending) {
          this.ws.send(msg, onSendError);
        }
      }
    } catch {
      this.close();
    }
  }
}

export class Broadcaster {
  private readonly state: AppState;
  clients = new Set<Client>();
  private dirtyRoles = new Set<ClientRole>(ROLES);
  live_dirty = true;
  private flushRequested = false;
  private lastBuild: Record<ClientRole, number> = { dash: 0.0, board: 0.0, hud: 0.0, live: 0.0 };
  private lastFlagMonitor = 0.0;
  private lastLive = 0.0;
  private lastPeriodic = 0.0;
  private timer: NodeJS.Timeout | null = null;
  private immediateScheduled = false;

  constructor(state: AppState) {
    this.state = state;
  }

  register(client: Client): void {
    this.clients.add(client);
  }

  unregister(client: Client): void {
    client.close();
    this.clients.delete(client);
    try {
      if (
        client.ws.readyState === WebSocket.OPEN ||
        client.ws.readyState === WebSocket.CONNECTING
      ) {
        client.ws.close();
      }
    } catch {
      // ignore close errors
    }
  }

  get count(): number {
    return this.clients.size;
  }

  get dirty(): boolean {
    return this.dirtyRoles.size > 0;
  }

  markDirty(roles?: readonly ClientRole[], immediate = false): void {
    for (const r of roles ?? ROLES) this.dirtyRoles.add(r);
    if (immediate) {
      this.flushRequested = true;
      if (!this.immediateScheduled && this.timer !== null) {
        this.immediateScheduled = true;
        setImmediate(() => {
          this.immediateScheduled = false;
          if (this.flushRequested) {
            this.flushRequested = false;
            this.step(true);
          }
        });
      }
    }
  }

  markLive(): void {
    this.live_dirty = true;
  }

  broadcast(message: string, roles: readonly ClientRole[] = ["dash", "board", "live"]): void {
    const roleSet = new Set<ClientRole>(roles);
    for (const c of Array.from(this.clients)) {
      if (!c.closed && roleSet.has(c.role)) {
        c.pushEvent(message);
      }
    }
  }

  private buildStateDict(): Record<string, unknown> {
    const s = this.state;
    const data = s.race_control.getRaceData();
    data.online_users = Array.from(s.onlineDrivers);
    data.online_admins = Array.from(s.onlineAdmins);
    return {
      ...data,
      focus: s.race_control.broadcast_focus,
      server_ts: Date.now() / 1000,
    };
  }

  private static sanitizedView(full: Record<string, unknown>): Record<string, unknown> {
    const { log_entries: _l, driver_lap_timings: _t, online_admins: _a, ...view } = full;
    const driversRaw = Array.isArray(full.drivers) ? full.drivers : [];
    view.drivers = driversRaw.map((d) => {
      if (!d || typeof d !== "object") return d;
      const { penalty_log: _p, ...rest } = d as Record<string, unknown>;
      return rest;
    });
    view.type = "state";
    view.graphics_active = full.graphics_active ?? true;
    if ("race_elapsed_secs" in full) {
      view.session_time = full.race_elapsed_secs;
    }
    return view;
  }

  buildInitial(client: Client): string {
    const rc = this.state.race_control;
    if (client.role === "hud") {
      const payload = rc.buildHudPayload(client.driver_id ?? 0, rc.computePositions());
      payload.server_ts = Date.now() / 1000;
      return JSON.stringify(payload);
    }
    const full = this.buildStateDict();
    if (client.role === "dash") {
      full.type = "state";
      return JSON.stringify(full);
    }
    return JSON.stringify(Broadcaster.sanitizedView(full));
  }

  start(): void {
    if (this.timer !== null) return;
    this.timer = setInterval(() => {
      const forced = this.flushRequested;
      this.flushRequested = false;
      try {
        this.step(forced);
      } catch (err) {
        console.error("[Broadcaster] step error:", err);
      }
    }, TICK_MS);
  }

  stop(): void {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
    for (const c of Array.from(this.clients)) {
      this.unregister(c);
    }
  }

  step(forced = false, nowOverride?: number): void {
    const now = nowOverride ?? monoNowSecs();
    const rc = this.state.race_control;

    if (now - this.lastFlagMonitor >= FLAG_MONITOR_SECS) {
      this.lastFlagMonitor = now;
      if (rc.tick()) {
        for (const r of ROLES) this.dirtyRoles.add(r);
      }
    }

    const countdownActive = Boolean(
      rc.penalty_manager.active_give_backs.size > 0 ||
        rc.sequence_start_time > 0.0 ||
        rc.active_penalty !== null ||
        rc.flags.sc_ending ||
        rc.green_flag_end_time > 0.0 ||
        (rc.session_mode === "endurance" && rc.endurance.active) ||
        rc.lap_timing.hasRunningLaps(),
    );

    if (countdownActive && now - this.lastPeriodic >= PERIODIC_REFRESH_SECS) {
      this.lastPeriodic = now;
      for (const r of ROLES) this.dirtyRoles.add(r);
    }

    if (this.clients.size === 0) return;

    const rolesPresent = new Set<ClientRole>();
    for (const c of this.clients) {
      if (!c.closed) rolesPresent.add(c.role);
    }

    const dueRoles = new Set<ClientRole>();
    for (const role of rolesPresent) {
      const last = this.lastBuild[role];
      if (
        (this.dirtyRoles.has(role) && (forced || now - last >= STATE_MIN_INTERVAL[role])) ||
        now - last >= HEARTBEAT_SECS
      ) {
        dueRoles.add(role);
      }
    }

    const messages: Partial<Record<ClientRole, string>> = {};
    const hudPayloads = new Map<number, string>();

    if (dueRoles.size > 0) {
      if (dueRoles.has("dash") || dueRoles.has("board") || dueRoles.has("live")) {
        const full = this.buildStateDict();
        if (dueRoles.has("dash")) {
          messages.dash = JSON.stringify({ ...full, type: "state" });
        }
        if (dueRoles.has("board") || dueRoles.has("live")) {
          const sanitizedStr = JSON.stringify(Broadcaster.sanitizedView(full));
          messages.board = sanitizedStr;
          messages.live = sanitizedStr;
        }
      }
      if (dueRoles.has("hud")) {
        const positions = rc.computePositions();
        const blackFlags = Array.from(rc.drivers.values())
          .filter((d) => d.black_flag)
          .map((d) => `#${d.number} ${d.name}`);
        for (const c of this.clients) {
          if (c.role !== "hud" || c.closed) continue;
          const did = c.driver_id ?? 0;
          if (!hudPayloads.has(did)) {
            hudPayloads.set(did, JSON.stringify(rc.buildHudPayload(did, positions, blackFlags)));
          }
        }
      }

      for (const r of dueRoles) {
        this.lastBuild[r] = now;
        this.dirtyRoles.delete(r);
      }
    }

    let liveMsg: string | null = null;
    if (
      rolesPresent.has("live") &&
      now - this.lastLive >= LIVE_FRAME_SECS &&
      (this.live_dirty || now - this.lastLive >= HEARTBEAT_SECS)
    ) {
      this.lastLive = now;
      this.live_dirty = false;
      liveMsg = JSON.stringify({ type: "pos", ts: Date.now() / 1000, cars: rc.buildLiveFrame() });
    }

    const nowTs = Date.now() / 1000;
    const deadClients: Client[] = [];

    for (const c of Array.from(this.clients)) {
      if (c.closed || c.ws.readyState !== WebSocket.OPEN) {
        deadClients.push(c);
        continue;
      }

      if (c.role === "hud") {
        const body = hudPayloads.get(c.driver_id ?? 0);
        if (body === undefined) continue;
        const lastAt = c.last_sent_at.get("state") ?? 0.0;
        if (body === c.last_body.get("state") && now - lastAt < HEARTBEAT_SECS) continue;
        c.last_body.set("state", body);
        c.last_sent_at.set("state", now);
        c.offer(
          "state",
          body.endsWith("}") ? `${body.slice(0, -1)},"server_ts":${nowTs.toFixed(3)}}` : body,
        );
      } else {
        const msg = messages[c.role];
        if (msg !== undefined) c.offer("state", msg);
        if (c.role === "live" && liveMsg !== null) c.offer("pos", liveMsg);
      }
    }

    for (const c of deadClients) {
      this.unregister(c);
    }
  }
}
