import crypto from "node:crypto";
import BetterSqlite3 from "better-sqlite3";
import type { SponsorPayload } from "../models/race.js";
import { hashPassword, verifyPassword } from "./password.js";

const BRIGHT_COLORS = [
  "#E10600",
  "#00FF87",
  "#00E5FF",
  "#FF3F00",
  "#FFD700",
  "#FF007F",
  "#76FF03",
  "#FF8F00",
  "#D500F9",
  "#3B82F6",
  "#10B981",
  "#EC4899",
  "#F59E0B",
  "#8B5CF6",
  "#06B6D4",
] as const;

export function generateBrightColor(): string {
  return BRIGHT_COLORS[crypto.randomInt(0, BRIGHT_COLORS.length)] ?? "#E10600";
}

export interface DbUser {
  id: number;
  username: string;
  password_hash: string;
  driver_name: string;
  driver_number: number;
  team: string;
  color: string;
  role: string;
}

export type DbUserSafe = Omit<DbUser, "password_hash">;

export function userToSafeDict(user: DbUser): DbUserSafe {
  return {
    id: user.id,
    username: user.username,
    driver_name: user.driver_name,
    driver_number: user.driver_number,
    team: user.team,
    color: user.color,
    role: user.role,
  };
}

export interface DbDriver {
  id: number;
  grid_position: number;
  number: number;
  name: string;
  team: string;
  color: string;
  photo_url: string;
}

export interface DbEnduranceCar {
  id: number;
  car_number: number;
  team_name: string;
  car_class: string;
  color: string;
  driver_1: string;
  driver_2: string;
  driver_3: string;
  grid_position: number;
  driver_1_photo: string;
  driver_2_photo: string;
  driver_3_photo: string;
}

export interface DbEnduranceCarPayload extends DbEnduranceCar {
  drivers: string[];
  driver_photos: string[];
}

export function enduranceCarToDict(car: DbEnduranceCar): DbEnduranceCarPayload {
  const pairs: Array<[string, string]> = [
    [car.driver_1, car.driver_1_photo],
    [car.driver_2, car.driver_2_photo],
    [car.driver_3, car.driver_3_photo],
  ].filter(([d]) => Boolean(d)) as Array<[string, string]>;
  return {
    ...car,
    drivers: pairs.map(([d]) => d),
    driver_photos: pairs.map(([, p]) => p),
  };
}

export interface DbTeam {
  id: number;
  name: string;
  color: string;
  logo_url: string;
  created_at: number;
}

export interface DbSponsor {
  id: number;
  name: string;
  logo_url: string;
  aspect_ratio: string;
  headline: string;
  subtitle: string;
  display_order: number;
  is_active: boolean;
}

export function sponsorToDict(s: DbSponsor): SponsorPayload {
  return {
    id: s.id,
    name: s.name,
    logo_url: s.logo_url,
    logoUrl: s.logo_url,
    aspect_ratio: s.aspect_ratio,
    aspectRatio: s.aspect_ratio,
    headline: s.headline,
    subtitle: s.subtitle,
    display_order: s.display_order,
    displayOrder: s.display_order,
    is_active: s.is_active,
    isActive: s.is_active,
  };
}

export interface SpectatorRecord {
  id: number;
  name: string;
  token: string;
  is_active: number;
  color: string;
}

export interface ChatRecord {
  id: number;
  sender: string;
  message: string;
  timestamp: number;
  color: string;
}

interface RawSponsorRow {
  id: number;
  name: string;
  logo_url: string;
  aspect_ratio: string;
  headline: string;
  subtitle: string;
  display_order: number;
  is_active: number;
}

function isGoldSender(sender: string): boolean {
  return sender.startsWith("[Admin]") || sender.startsWith("🏁") || sender.startsWith("⚠️");
}

export class Database {
  private readonly dbPath: string;
  private db: BetterSqlite3.Database | null = null;

  constructor(dbPath: string) {
    this.dbPath = dbPath;
  }

  connect(): void {
    this.db = new BetterSqlite3(this.dbPath);
    this.db.pragma("journal_mode = WAL");
  }

  close(): void {
    if (this.db) {
      this.db.close();
      this.db = null;
    }
  }

  private get conn(): BetterSqlite3.Database {
    if (!this.db) throw new Error("Database not connected");
    return this.db;
  }

  init(): void {
    this.conn.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        driver_name TEXT NOT NULL DEFAULT '',
        driver_number INTEGER NOT NULL DEFAULT 0,
        team TEXT NOT NULL DEFAULT '',
        color TEXT NOT NULL DEFAULT '#FFFFFF',
        role TEXT NOT NULL DEFAULT 'driver'
      );

      CREATE TABLE IF NOT EXISTS drivers (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        grid_position INTEGER NOT NULL DEFAULT 0,
        number INTEGER NOT NULL UNIQUE,
        name TEXT NOT NULL,
        team TEXT NOT NULL DEFAULT '',
        color TEXT NOT NULL DEFAULT '#FFFFFF',
        photo_url TEXT NOT NULL DEFAULT ''
      );

      CREATE TABLE IF NOT EXISTS spectators (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        token TEXT UNIQUE NOT NULL,
        is_active INTEGER NOT NULL DEFAULT 1,
        color TEXT NOT NULL DEFAULT '#FFFFFF'
      );

      CREATE TABLE IF NOT EXISTS chats (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        sender TEXT NOT NULL,
        message TEXT NOT NULL,
        timestamp REAL NOT NULL
      );

      CREATE TABLE IF NOT EXISTS endurance_cars (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        car_number INTEGER UNIQUE NOT NULL,
        team_name TEXT NOT NULL,
        car_class TEXT NOT NULL,
        color TEXT NOT NULL DEFAULT '#E10600',
        driver_1 TEXT NOT NULL,
        driver_2 TEXT NOT NULL DEFAULT '',
        driver_3 TEXT NOT NULL DEFAULT '',
        driver_1_photo TEXT NOT NULL DEFAULT '',
        driver_2_photo TEXT NOT NULL DEFAULT '',
        driver_3_photo TEXT NOT NULL DEFAULT '',
        grid_position INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS teams (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT UNIQUE NOT NULL,
        color TEXT NOT NULL DEFAULT '#E10600',
        logo_url TEXT NOT NULL DEFAULT 'https://cdn.jsdelivr.net/gh/rahulbhatara/samcjgv-tools@main/assets/logo_samc.png',
        created_at REAL NOT NULL
      );

      CREATE TABLE IF NOT EXISTS sponsors (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        logo_url TEXT NOT NULL,
        aspect_ratio TEXT NOT NULL DEFAULT '18:5',
        headline TEXT NOT NULL DEFAULT '',
        subtitle TEXT NOT NULL DEFAULT '',
        display_order INTEGER NOT NULL DEFAULT 0,
        is_active INTEGER NOT NULL DEFAULT 1
      );
    `);

    this.safeAddColumn("drivers", "photo_url", "TEXT NOT NULL DEFAULT ''");
    this.safeAddColumn("spectators", "color", "TEXT NOT NULL DEFAULT '#FFFFFF'");
    this.safeAddColumn("endurance_cars", "driver_1_photo", "TEXT NOT NULL DEFAULT ''");
    this.safeAddColumn("endurance_cars", "driver_2_photo", "TEXT NOT NULL DEFAULT ''");
    this.safeAddColumn("endurance_cars", "driver_3_photo", "TEXT NOT NULL DEFAULT ''");

    this.conn.exec(`
      CREATE UNIQUE INDEX IF NOT EXISTS idx_drivers_number_unique ON drivers(number);
      CREATE INDEX IF NOT EXISTS idx_drivers_name ON drivers(name);
      CREATE INDEX IF NOT EXISTS idx_spectators_name ON spectators(name);
      CREATE INDEX IF NOT EXISTS idx_chats_id ON chats(id);
      CREATE INDEX IF NOT EXISTS idx_endurance_cars_grid ON endurance_cars(grid_position, car_number);
      CREATE INDEX IF NOT EXISTS idx_teams_name ON teams(name);
      CREATE INDEX IF NOT EXISTS idx_sponsors_order ON sponsors(display_order, id);
    `);

    const sponsorCount = this.conn
      .prepare("SELECT COUNT(*) as cnt FROM sponsors")
      .get() as { cnt: number } | undefined;

    if (sponsorCount && sponsorCount.cnt === 0) {
      this.conn.exec(`
        INSERT INTO sponsors (name, logo_url, aspect_ratio, headline, subtitle, display_order, is_active)
        VALUES
        ('San Andreas Motorsport Federation', 'https://cdn.jsdelivr.net/gh/rahulbhatara/samcjgv-tools@main/assets/SAMF.png', '18:5', 'OFFICIAL SANCTIONING BODY', 'San Andreas Motorsport Federation • Sanctioned Event', 1, 1),
        ('Los Santos News Network', 'https://cdn.jsdelivr.net/gh/rahulbhatara/samcjgv-tools@main/assets/logo_lsnn3.png', '18:5', 'OFFICIAL BROADCAST PARTNER', 'LSNN Live Coverage & Official Telemetry', 2, 1)
      `);
      console.log("[DB] Default 18:5 sponsors seeded");
    }

    const adminRow = this.conn
      .prepare("SELECT id FROM users WHERE username = 'admin' LIMIT 1")
      .get();

    if (!adminRow) {
      const defaultPw = process.env.ADMIN_DEFAULT_PASSWORD?.trim() || "admin";
      this.conn
        .prepare(
          `INSERT INTO users (username, password_hash, driver_name, driver_number, team, color, role)
           VALUES ('admin', ?, '', 0, '', '', 'admin')`,
        )
        .run(hashPassword(defaultPw));
      console.log("[DB] Admin user seeded (change default password!)");
    }

    console.log("[DB] Database initialized");
  }

  private safeAddColumn(table: string, column: string, definition: string): void {
    try {
      this.conn.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
    } catch {
      // Column already exists
    }
  }

  private runDynamicUpdate(
    table: "endurance_cars" | "teams" | "sponsors",
    keyCol: "car_number" | "id",
    keyVal: number,
    fields: Array<[string, unknown]>,
  ): boolean {
    const sets: string[] = [];
    const params: unknown[] = [];
    for (const [col, val] of fields) {
      if (val !== undefined) {
        sets.push(`${col} = ?`);
        params.push(val);
      }
    }
    if (sets.length === 0) {
      return (
        this.conn.prepare(`SELECT 1 FROM ${table} WHERE ${keyCol} = ? LIMIT 1`).get(keyVal) !==
        undefined
      );
    }
    params.push(keyVal);
    return (
      this.conn
        .prepare(`UPDATE ${table} SET ${sets.join(", ")} WHERE ${keyCol} = ?`)
        .run(...params).changes > 0
    );
  }

  // ─── Users ──────────────────────────────────────────────────────────

  getUserByUsername(username: string): DbUser | null {
    const row = this.conn
      .prepare(
        "SELECT id, username, password_hash, driver_name, driver_number, team, color, role FROM users WHERE username = ?",
      )
      .get(username) as DbUser | undefined;
    return row ?? null;
  }

  getUserById(userId: number): DbUser | null {
    const row = this.conn
      .prepare(
        "SELECT id, username, password_hash, driver_name, driver_number, team, color, role FROM users WHERE id = ?",
      )
      .get(userId) as DbUser | undefined;
    return row ?? null;
  }

  getAllUsers(): DbUser[] {
    return this.conn
      .prepare(
        "SELECT id, username, password_hash, driver_name, driver_number, team, color, role FROM users ORDER BY id",
      )
      .all() as DbUser[];
  }

  createUser(
    username: string,
    password: string,
    role: string,
    driverName: string,
    driverNumber: number,
    team: string,
    color: string,
  ): number {
    const info = this.conn
      .prepare(
        `INSERT INTO users (username, password_hash, driver_name, driver_number, team, color, role)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(username, hashPassword(password), driverName, driverNumber, team, color, role);
    return Number(info.lastInsertRowid) || 0;
  }

  deleteUser(userId: number): boolean {
    return this.conn.prepare("DELETE FROM users WHERE id = ?").run(userId).changes > 0;
  }

  verifyUserPassword(user: DbUser, password: string): boolean {
    return verifyPassword(password, user.password_hash);
  }

  // ─── Drivers ────────────────────────────────────────────────────────

  getAllDrivers(): DbDriver[] {
    return this.conn
      .prepare(
        "SELECT id, grid_position, number, name, team, color, photo_url FROM drivers ORDER BY grid_position",
      )
      .all() as DbDriver[];
  }

  clearDrivers(): number {
    return this.conn.prepare("DELETE FROM drivers").run().changes;
  }

  insertOrUpdateDriver(
    number: number,
    name: string,
    team = "",
    color = "#FFFFFF",
    gridPosition = 0,
    photoUrl = "",
  ): number {
    const row = this.conn
      .prepare(
        `INSERT INTO drivers (grid_position, number, name, team, color, photo_url)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(number) DO UPDATE SET
           name=excluded.name,
           team=excluded.team,
           color=excluded.color,
           photo_url=excluded.photo_url,
           grid_position=excluded.grid_position
         RETURNING id`,
      )
      .get(gridPosition, number, name, team, color, photoUrl) as { id: number } | undefined;
    return row ? row.id : 0;
  }

  renumberDriver(
    oldNumber: number,
    newNumber: number,
    name: string,
    team: string,
    color: string,
    gridPosition: number,
    photoUrl: string,
  ): number {
    const tx = this.conn.transaction((): number => {
      if (oldNumber !== newNumber) {
        this.conn.prepare("DELETE FROM drivers WHERE number = ?").run(oldNumber);
      }
      return this.insertOrUpdateDriver(newNumber, name, team, color, gridPosition, photoUrl);
    });
    return tx();
  }

  deleteDriverByNumber(number: number): boolean {
    return this.conn.prepare("DELETE FROM drivers WHERE number = ?").run(number).changes > 0;
  }

  // ─── Spectators ─────────────────────────────────────────────────────

  getAllSpectators(): SpectatorRecord[] {
    return this.conn
      .prepare("SELECT id, name, token, is_active, color FROM spectators ORDER BY name")
      .all() as SpectatorRecord[];
  }

  createSpectator(token = "", name = ""): SpectatorRecord {
    const tokenClean =
      token.trim() || `SAMC-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
    const color = generateBrightColor();
    const nameClean = name.trim();
    const info = this.conn
      .prepare("INSERT INTO spectators (name, token, is_active, color) VALUES (?, ?, 1, ?)")
      .run(nameClean, tokenClean, color);
    return {
      id: Number(info.lastInsertRowid) || 0,
      name: nameClean,
      token: tokenClean,
      is_active: 1,
      color,
    };
  }

  batchCreateSpectators(count: number, prefix = "SAMC"): SpectatorRecord[] {
    const safeCount = Math.max(0, Math.min(Math.trunc(count), 100));
    const pfx = prefix.trim().toUpperCase() || "SAMC";
    const insertStmt = this.conn.prepare(
      "INSERT INTO spectators (name, token, is_active, color) VALUES (?, ?, 1, ?)",
    );

    const tx = this.conn.transaction((n: number): SpectatorRecord[] => {
      const created: SpectatorRecord[] = [];
      for (let i = 0; i < n; i++) {
        const color = generateBrightColor();
        for (let attempt = 0; attempt < 5; attempt++) {
          const token = `${pfx}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
          try {
            const info = insertStmt.run("", token, color);
            created.push({
              id: Number(info.lastInsertRowid) || 0,
              name: "",
              token,
              is_active: 1,
              color,
            });
            break;
          } catch (err) {
            if (attempt === 4) throw err;
          }
        }
      }
      return created;
    });

    return tx(safeCount);
  }

  deleteSpectator(spectatorId: number): boolean {
    return this.conn.prepare("DELETE FROM spectators WHERE id = ?").run(spectatorId).changes > 0;
  }

  validateSpectator(name: string, token: string): boolean {
    const clean = token.trim();
    if (!clean) return false;
    const cleanName = name.trim();
    if (cleanName) {
      return (
        this.conn
          .prepare("UPDATE spectators SET name = ? WHERE token = ? AND is_active = 1")
          .run(cleanName, clean).changes > 0
      );
    }
    return (
      this.conn
        .prepare("SELECT 1 FROM spectators WHERE token = ? AND is_active = 1 LIMIT 1")
        .get(clean) !== undefined
    );
  }

  // ─── Chats ──────────────────────────────────────────────────────────

  getSenderColor(sender: string): string {
    if (isGoldSender(sender)) return "#FFD700";
    const spec = this.conn
      .prepare("SELECT color FROM spectators WHERE name = ? LIMIT 1")
      .get(sender) as { color: string } | undefined;
    if (spec) return spec.color;
    const drv = this.conn
      .prepare("SELECT color FROM drivers WHERE name = ? LIMIT 1")
      .get(sender) as { color: string } | undefined;
    return drv ? drv.color : "#FFFFFF";
  }

  saveChatMessage(sender: string, message: string, timestamp: number): number {
    const info = this.conn
      .prepare("INSERT INTO chats (sender, message, timestamp) VALUES (?, ?, ?)")
      .run(sender, message, timestamp);
    return Number(info.lastInsertRowid) || 0;
  }

  getChatHistory(limit = 50): ChatRecord[] {
    const rows = this.conn
      .prepare(
        `SELECT
           c.id,
           c.sender,
           c.message,
           c.timestamp,
           COALESCE(
             (SELECT s.color FROM spectators s WHERE s.name = c.sender LIMIT 1),
             (SELECT d.color FROM drivers d WHERE d.name = c.sender LIMIT 1),
             '#FFFFFF'
           ) as color
         FROM chats c
         ORDER BY c.id DESC
         LIMIT ?`,
      )
      .all(limit) as ChatRecord[];

    return rows
      .map((r) => ({
        id: r.id,
        sender: r.sender,
        message: r.message,
        timestamp: r.timestamp,
        color: isGoldSender(r.sender) ? "#FFD700" : r.color,
      }))
      .reverse();
  }

  deleteChatMessage(chatId: number): boolean {
    return this.conn.prepare("DELETE FROM chats WHERE id = ?").run(chatId).changes > 0;
  }

  clearAllChats(): number {
    return this.conn.prepare("DELETE FROM chats").run().changes;
  }

  clearUserChats(sender: string): number {
    return this.conn.prepare("DELETE FROM chats WHERE sender = ?").run(sender).changes;
  }

  // ─── Endurance Cars ─────────────────────────────────────────────────

  getAllEnduranceCars(): DbEnduranceCar[] {
    return this.conn
      .prepare(
        `SELECT id, car_number, team_name, car_class, color, driver_1, driver_2, driver_3,
                driver_1_photo, driver_2_photo, driver_3_photo, grid_position
         FROM endurance_cars ORDER BY grid_position ASC, car_number ASC`,
      )
      .all() as DbEnduranceCar[];
  }

  getEnduranceCarByNumber(carNumber: number): DbEnduranceCar | null {
    const row = this.conn
      .prepare(
        `SELECT id, car_number, team_name, car_class, color, driver_1, driver_2, driver_3,
                driver_1_photo, driver_2_photo, driver_3_photo, grid_position
         FROM endurance_cars WHERE car_number = ?`,
      )
      .get(carNumber) as DbEnduranceCar | undefined;
    return row ?? null;
  }

  createEnduranceCar(params: {
    car_number: number;
    team_name: string;
    car_class: string;
    color: string;
    driver_1: string;
    driver_2?: string;
    driver_3?: string;
    grid_position?: number;
    driver_1_photo?: string;
    driver_2_photo?: string;
    driver_3_photo?: string;
  }): number {
    const row = this.conn
      .prepare(
        `INSERT INTO endurance_cars (
           car_number, team_name, car_class, color,
           driver_1, driver_2, driver_3,
           driver_1_photo, driver_2_photo, driver_3_photo, grid_position
         )
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(car_number) DO UPDATE SET
           team_name=excluded.team_name,
           car_class=excluded.car_class,
           color=excluded.color,
           driver_1=excluded.driver_1,
           driver_2=excluded.driver_2,
           driver_3=excluded.driver_3,
           driver_1_photo=excluded.driver_1_photo,
           driver_2_photo=excluded.driver_2_photo,
           driver_3_photo=excluded.driver_3_photo,
           grid_position=excluded.grid_position
         RETURNING id`,
      )
      .get(
        params.car_number,
        params.team_name,
        params.car_class,
        params.color,
        params.driver_1,
        params.driver_2 ?? "",
        params.driver_3 ?? "",
        params.driver_1_photo ?? "",
        params.driver_2_photo ?? "",
        params.driver_3_photo ?? "",
        params.grid_position ?? 0,
      ) as { id: number } | undefined;
    return row ? row.id : 0;
  }

  updateEnduranceCar(
    carNumber: number,
    updates: {
      team_name?: string;
      car_class?: string;
      color?: string;
      driver_1?: string;
      driver_2?: string;
      driver_3?: string;
      grid_position?: number;
      driver_1_photo?: string;
      driver_2_photo?: string;
      driver_3_photo?: string;
    },
  ): boolean {
    return this.runDynamicUpdate("endurance_cars", "car_number", carNumber, [
      ["team_name", updates.team_name],
      ["car_class", updates.car_class],
      ["color", updates.color],
      ["driver_1", updates.driver_1],
      ["driver_2", updates.driver_2],
      ["driver_3", updates.driver_3],
      ["driver_1_photo", updates.driver_1_photo],
      ["driver_2_photo", updates.driver_2_photo],
      ["driver_3_photo", updates.driver_3_photo],
      ["grid_position", updates.grid_position],
    ]);
  }

  deleteEnduranceCar(carNumber: number): boolean {
    return (
      this.conn.prepare("DELETE FROM endurance_cars WHERE car_number = ?").run(carNumber).changes >
      0
    );
  }

  clearEnduranceCars(): number {
    return this.conn.prepare("DELETE FROM endurance_cars").run().changes;
  }

  // ─── Teams ──────────────────────────────────────────────────────────

  createTeam(
    name: string,
    color = "#E10600",
    logoUrl = "https://cdn.jsdelivr.net/gh/rahulbhatara/samcjgv-tools@main/assets/logo_samc.png",
  ): number {
    const info = this.conn
      .prepare("INSERT INTO teams (name, color, logo_url, created_at) VALUES (?, ?, ?, ?)")
      .run(name.trim(), color.trim(), logoUrl.trim(), Date.now() / 1000);
    return Number(info.lastInsertRowid) || 0;
  }

  getAllTeams(): DbTeam[] {
    return this.conn
      .prepare("SELECT id, name, color, logo_url, created_at FROM teams ORDER BY name ASC")
      .all() as DbTeam[];
  }

  getTeamById(teamId: number): DbTeam | null {
    const row = this.conn
      .prepare("SELECT id, name, color, logo_url, created_at FROM teams WHERE id = ? LIMIT 1")
      .get(teamId) as DbTeam | undefined;
    return row ?? null;
  }

  getTeamByName(name: string): DbTeam | null {
    const row = this.conn
      .prepare(
        "SELECT id, name, color, logo_url, created_at FROM teams WHERE LOWER(TRIM(name)) = LOWER(TRIM(?)) LIMIT 1",
      )
      .get(name) as DbTeam | undefined;
    return row ?? null;
  }

  updateTeam(
    teamId: number,
    updates: { name?: string; color?: string; logo_url?: string },
  ): boolean {
    return this.runDynamicUpdate("teams", "id", teamId, [
      ["name", updates.name?.trim()],
      ["color", updates.color?.trim()],
      ["logo_url", updates.logo_url?.trim()],
    ]);
  }

  syncTeamReferences(oldName: string, newName: string, newColor?: string): void {
    const oldClean = oldName.trim();
    const oldLower = oldClean.toLowerCase();
    const newClean = newName.trim() || oldClean;
    const renamed = Boolean(oldLower && oldClean !== newClean);
    const hasColor = Boolean(newColor && newColor.trim());
    if (!oldLower || (!renamed && !hasColor)) return;

    const tx = this.conn.transaction(() => {
      const updateBoth = this.conn.prepare("UPDATE drivers SET team = ?, color = ? WHERE id = ?");
      const updateTeamOnly = this.conn.prepare("UPDATE drivers SET team = ? WHERE id = ?");
      const updateColorOnly = this.conn.prepare("UPDATE drivers SET color = ? WHERE id = ?");

      for (const drv of this.getAllDrivers()) {
        const current = drv.team.trim();
        const lower = current.toLowerCase();
        const isExact = lower === oldLower;
        const isPrefixed = lower.startsWith(`${oldLower} [`);
        if (!isExact && !isPrefixed) continue;

        const nextTeam = isExact ? newClean : `${newClean}${current.slice(oldClean.length)}`;
        if (renamed && hasColor) {
          updateBoth.run(nextTeam, newColor!.trim(), drv.id);
        } else if (renamed) {
          updateTeamOnly.run(nextTeam, drv.id);
        } else if (hasColor) {
          updateColorOnly.run(newColor!.trim(), drv.id);
        }
      }

      if (renamed && hasColor) {
        this.conn
          .prepare(
            "UPDATE endurance_cars SET team_name = ?, color = ? WHERE LOWER(TRIM(team_name)) = ?",
          )
          .run(newClean, newColor!.trim(), oldLower);
      } else if (renamed) {
        this.conn
          .prepare("UPDATE endurance_cars SET team_name = ? WHERE LOWER(TRIM(team_name)) = ?")
          .run(newClean, oldLower);
      } else if (hasColor) {
        this.conn
          .prepare("UPDATE endurance_cars SET color = ? WHERE LOWER(TRIM(team_name)) = ?")
          .run(newColor!.trim(), oldLower);
      }
    });

    tx();
  }

  renameTeamReferences(oldName: string, newName: string): void {
    this.syncTeamReferences(oldName, newName);
  }

  deleteTeam(teamId: number): boolean {
    return this.conn.prepare("DELETE FROM teams WHERE id = ?").run(teamId).changes > 0;
  }

  countDriversAndCarsByTeam(teamName: string): [number, number] {
    const tClean = teamName.trim().toLowerCase();
    const prefix = `${tClean} [`;
    const rowD = this.conn
      .prepare(
        `SELECT COUNT(*) as cnt FROM drivers
         WHERE LOWER(TRIM(team)) = ?
            OR SUBSTR(LOWER(TRIM(team)), 1, ?) = ?`,
      )
      .get(tClean, prefix.length, prefix) as { cnt: number } | undefined;
    const rowC = this.conn
      .prepare("SELECT COUNT(*) as cnt FROM endurance_cars WHERE LOWER(TRIM(team_name)) = ?")
      .get(tClean) as { cnt: number } | undefined;
    return [rowD?.cnt ?? 0, rowC?.cnt ?? 0];
  }

  // ─── Sponsors ───────────────────────────────────────────────────────

  private mapSponsorRow(r: RawSponsorRow): DbSponsor {
    return {
      id: r.id,
      name: r.name,
      logo_url: r.logo_url,
      aspect_ratio: r.aspect_ratio || "18:5",
      headline: r.headline || "",
      subtitle: r.subtitle || "",
      display_order: r.display_order || 0,
      is_active: Boolean(r.is_active),
    };
  }

  getAllSponsors(): DbSponsor[] {
    const rows = this.conn
      .prepare(
        "SELECT id, name, logo_url, aspect_ratio, headline, subtitle, display_order, is_active FROM sponsors ORDER BY display_order ASC, id ASC",
      )
      .all() as RawSponsorRow[];
    return rows.map((r) => this.mapSponsorRow(r));
  }

  getActiveSponsors(): DbSponsor[] {
    const rows = this.conn
      .prepare(
        "SELECT id, name, logo_url, aspect_ratio, headline, subtitle, display_order, is_active FROM sponsors WHERE is_active = 1 ORDER BY display_order ASC, id ASC",
      )
      .all() as RawSponsorRow[];
    return rows.map((r) => this.mapSponsorRow(r));
  }

  getSponsorById(sponsorId: number): DbSponsor | null {
    const row = this.conn
      .prepare(
        "SELECT id, name, logo_url, aspect_ratio, headline, subtitle, display_order, is_active FROM sponsors WHERE id = ? LIMIT 1",
      )
      .get(sponsorId) as RawSponsorRow | undefined;
    return row ? this.mapSponsorRow(row) : null;
  }

  createSponsor(params: {
    name: string;
    logo_url: string;
    aspect_ratio?: string;
    headline?: string;
    subtitle?: string;
    display_order?: number;
    is_active?: boolean;
  }): number {
    const info = this.conn
      .prepare(
        `INSERT INTO sponsors (name, logo_url, aspect_ratio, headline, subtitle, display_order, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        params.name.trim(),
        params.logo_url.trim(),
        (params.aspect_ratio ?? "18:5").trim() || "18:5",
        (params.headline ?? "").trim(),
        (params.subtitle ?? "").trim(),
        Math.trunc(params.display_order ?? 0),
        params.is_active === false ? 0 : 1,
      );
    return Number(info.lastInsertRowid) || 0;
  }

  updateSponsor(
    sponsorId: number,
    updates: {
      name?: string;
      logo_url?: string;
      aspect_ratio?: string;
      headline?: string;
      subtitle?: string;
      display_order?: number;
      is_active?: boolean;
    },
  ): boolean {
    return this.runDynamicUpdate("sponsors", "id", sponsorId, [
      ["name", updates.name?.trim()],
      ["logo_url", updates.logo_url?.trim()],
      ["aspect_ratio", updates.aspect_ratio?.trim()],
      ["headline", updates.headline?.trim()],
      ["subtitle", updates.subtitle?.trim()],
      ["display_order", updates.display_order !== undefined ? Math.trunc(updates.display_order) : undefined],
      ["is_active", updates.is_active !== undefined ? (updates.is_active ? 1 : 0) : undefined],
    ]);
  }

  deleteSponsor(sponsorId: number): boolean {
    return this.conn.prepare("DELETE FROM sponsors WHERE id = ?").run(sponsorId).changes > 0;
  }
}
