import type WebSocket from "ws";
import type { SessionUser } from "./auth/session.js";
import { RaceControl } from "./core/raceControl.js";
import type { Database } from "./db/database.js";
import { Broadcaster, type Client, type ClientRole } from "./realtime.js";

export interface ConnectionInfo {
  id: string;
  ip: string;
  driver_id: number | null;
  connected_at: number;
}

export class AppState {
  race_control: RaceControl;
  db: Database;
  broadcaster: Broadcaster;

  sessions = new Map<string, SessionUser>();

  online_driver_counts = new Map<number, number>();
  online_admin_counts = new Map<string, number>();

  driver_websockets = new Map<number, WebSocket>();
  driver_clients = new Map<number, Client>();

  tab_websockets = new Map<string, WebSocket>();
  tab_clients = new Map<string, Client>();

  blocked_ips = new Set<string>();
  debug_connections = new Map<string, ConnectionInfo>();

  last_cef_payload: string | null = null;
  last_cef_time = 0.0;

  chat_cooldowns = new Map<string, number>();

  constructor(db: Database) {
    this.db = db;
    this.race_control = new RaceControl();
    this.broadcaster = new Broadcaster(this);
  }

  get onlineDrivers(): Set<number> {
    return new Set(this.online_driver_counts.keys());
  }

  get onlineAdmins(): Set<string> {
    return new Set(this.online_admin_counts.keys());
  }

  addOnlineDriver(driverId: number): void {
    this.online_driver_counts.set(driverId, (this.online_driver_counts.get(driverId) ?? 0) + 1);
  }

  removeOnlineDriver(driverId: number): void {
    const count = (this.online_driver_counts.get(driverId) ?? 0) - 1;
    if (count <= 0) {
      this.online_driver_counts.delete(driverId);
    } else {
      this.online_driver_counts.set(driverId, count);
    }
  }

  addOnlineAdmin(username: string): void {
    this.online_admin_counts.set(username, (this.online_admin_counts.get(username) ?? 0) + 1);
  }

  removeOnlineAdmin(username: string): void {
    const count = (this.online_admin_counts.get(username) ?? 0) - 1;
    if (count <= 0) {
      this.online_admin_counts.delete(username);
    } else {
      this.online_admin_counts.set(username, count);
    }
  }

  broadcastState(force = false, roles?: readonly ClientRole[]): void {
    this.broadcaster.markDirty(roles, force);
  }

  broadcastEvent(payload: Record<string, unknown>): void {
    this.broadcaster.broadcast(JSON.stringify(payload));
  }
}

let stateInstance: AppState | null = null;

export function initState(db: Database): AppState {
  stateInstance = new AppState(db);
  return stateInstance;
}

export function getState(): AppState {
  if (!stateInstance) {
    throw new Error("AppState not initialized. Call initState() first.");
  }
  return stateInstance;
}
