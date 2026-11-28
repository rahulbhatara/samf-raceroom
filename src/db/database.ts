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
  const idx = crypto.randomInt(0, BRIGHT_COLORS.length);
  return BRIGHT_COLORS[idx] ?? "#E10600";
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

export interface DbUserSafe {
  id: number;
  username: string;
  driver_name: string;
  driver_number: number;
  team: string;
  color: string;
  role: string;
}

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
  ];
  return {
    ...car,
    drivers: pairs.filter(([d]) => Boolean(d)).map(([d]) => d),
    driver_photos: pairs.filter(([d]) => Boolean(d)).map(([, p]) => p),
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
    if (!this.db) {
      throw new Error("Database not connected");
    }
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
      const pwHash = hashPassword(defaultPw);
      this.conn
        .prepare(
          `INSERT INTO users (username, password_hash, driver_name, driver_number, team, color, role)
           VALUES ('admin', ?, '', 0, '', '', 'admin')`,
        )
        .run(pwHash);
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
    const pwHash = hashPassword(password);
    const info = this.conn
      .prepare(
        `INSERT INTO users (username, password_hash, driver_name, driver_number, team, color, role)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(username, pwHash, driverName, driverNumber, team, color, role);
    return Number(info.lastInsertRowid) || 0;
  }

  deleteUser(userId: number): boolean {
    const info = this.conn.prepare("DELETE FROM users WHERE id = ?").run(userId);
    return info.changes > 0;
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
    const info = this.conn.prepare("DELETE FROM drivers").run();
    return info.changes;
  }

  insertOrUpdateDriver(
    number: number,
    name: string,
    team = "",
    color = "#FFFFFF",
    gridPosition = 0,
    photoUrl = "",
  ): number {
    const info = this.conn
      .prepare(
        `INSERT INTO drivers (grid_position, number, name, team, color, photo_url)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(number) DO UPDATE SET
           name=excluded.name,
           team=excluded.team,
           color=excluded.color,
           photo_url=excluded.photo_url,
           grid_position=excluded.grid_position`,
      )
      .run(gridPosition, number, name, team, color, photoUrl);

    if (info.lastInsertRowid) {
      return Number(info.lastInsertRowid);
    }
    const row = this.conn
      .prepare("SELECT id FROM drivers WHERE number = ?")
      .get(number) as { id: number } | undefined;
    return row ? row.id : 0;
  }

  deleteDriverByNumber(number: number): boolean {
    const info = this.conn.prepare("DELETE FROM drivers WHERE number = ?").run(number);
    return info.changes > 0;
  }

  // ─── Spectators ─────────────────────────────────────────────────────

  getAllSpectators(): SpectatorRecord[] {
    return this.conn
      .prepare("SELECT id, name, token, is_active, color FROM spectators ORDER BY name")
      .all() as SpectatorRecord[];
  }

  createSpectator(token = "", name = ""): SpectatorRecord {
    const tokenClean = token.trim() || `SAMC-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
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
        let inserted: SpectatorRecord | null = null;
        for (let attempt = 0; attempt < 5; attempt++) {
          const token = `${pfx}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
          try {
            const info = insertStmt.run("", token, color);
            inserted = {
              id: Number(info.lastInsertRowid) || 0,
              name: "",
              token,
              is_active: 1,
              color,
            };
            break;
          } catch (err) {
            if (attempt === 4) {
              throw err;
            }
          }
        }
        if (inserted) {
          created.push(inserted);
        }
      }
      return created;
    });

    return tx(safeCount);
  }

  deleteSpectator(spectatorId: number): boolean {
    const info = this.conn.prepare("DELETE FROM spectators WHERE id = ?").run(spectatorId);
    return info.changes > 0;
  }

  validateSpectator(name: string, token: string): boolean {
    const clean = token.trim();
    if (!clean) {
      return false;
    }
    const cleanName = name.trim();
    if (cleanName) {
      const info = this.conn
        .prepare("UPDATE spectators SET name = ? WHERE token = ? AND is_active = 1")
        .run(cleanName, clean);
      return info.changes > 0;
    }
    const row = this.conn
      .prepare("SELECT 1 FROM spectators WHERE token = ? AND is_active = 1 LIMIT 1")
      .get(clean);
    return row !== undefined;
  }

  // ─── Chats ──────────────────────────────────────────────────────────

  getSenderColor(sender: string): string {
    if (sender.startsWith("[Admin]") || sender.startsWith("🏁") || sender.startsWith("⚠️")) {
      return "#FFD700";
    }
    const spec = this.conn
      .prepare("SELECT color FROM spectators WHERE name = ? LIMIT 1")
      .get(sender) as { color: string } | undefined;
    if (spec) {
      return spec.color;
    }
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
           COALESCE(s.color, d.color, '#FFFFFF') as color
         FROM chats c
         LEFT JOIN spectators s ON s.name = c.sender
         LEFT JOIN drivers d ON d.name = c.sender
         ORDER BY c.id DESC
         LIMIT ?`,
      )
      .all(limit) as ChatRecord[];

    const results = rows.map((r) => {
      let color = r.color;
      if (r.sender.startsWith("[Admin]") || r.sender.startsWith("🏁") || r.sender.startsWith("⚠️")) {
        color = "#FFD700";
      }
      return {
        id: r.id,
        sender: r.sender,
        message: r.message,
        timestamp: r.timestamp,
        color,
      };
    });
    results.reverse();
    return results;
  }

  deleteChatMessage(chatId: number): boolean {
    const info = this.conn.prepare("DELETE FROM chats WHERE id = ?").run(chatId);
    return info.changes > 0;
  }

  clearAllChats(): number {
    const info = this.conn.prepare("DELETE FROM chats").run();
    return info.changes;
  }

  clearUserChats(sender: string): number {
    const info = this.conn.prepare("DELETE FROM chats WHERE sender = ?").run(sender);
    return info.changes;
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
    const info = this.conn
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
           grid_position=excluded.grid_position`,
      )
      .run(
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
      );
    return Number(info.lastInsertRowid) || 0;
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
    const sets: string[] = [];
    const params: unknown[] = [];

    const addField = (col: string, val: unknown): void => {
      if (val !== undefined) {
        sets.push(`${col} = ?`);
        params.push(val);
      }
    };

    addField("team_name", updates.team_name);
    addField("car_class", updates.car_class);
    addField("color", updates.color);
    addField("driver_1", updates.driver_1);
    addField("driver_2", updates.driver_2);
    addField("driver_3", updates.driver_3);
    addField("driver_1_photo", updates.driver_1_photo);
    addField("driver_2_photo", updates.driver_2_photo);
    addField("driver_3_photo", updates.driver_3_photo);
    addField("grid_position", updates.grid_position);

    if (sets.length === 0) {
      const exists = this.conn
        .prepare("SELECT 1 FROM endurance_cars WHERE car_number = ? LIMIT 1")
        .get(carNumber);
      return exists !== undefined;
    }

    params.push(carNumber);
    const info = this.conn
      .prepare(`UPDATE endurance_cars SET ${sets.join(", ")} WHERE car_number = ?`)
      .run(...params);
    return info.changes > 0;
  }

  deleteEnduranceCar(carNumber: number): boolean {
    const info = this.conn
      .prepare("DELETE FROM endurance_cars WHERE car_number = ?")
      .run(carNumber);
    return info.changes > 0;
  }

  clearEnduranceCars(): number {
    const info = this.conn.prepare("DELETE FROM endurance_cars").run();
    return info.changes;
  }

  // ─── Teams ──────────────────────────────────────────────────────────

  createTeam(
    name: string,
    color = "#E10600",
    logoUrl = "https://cdn.jsdelivr.net/gh/rahulbhatara/samcjgv-tools@main/assets/logo_samc.png",
  ): number {
    const now = Date.now() / 1000;
    const info = this.conn
      .prepare("INSERT INTO teams (name, color, logo_url, created_at) VALUES (?, ?, ?, ?)")
      .run(name.trim(), color.trim(), logoUrl.trim(), now);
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
    const sets: string[] = [];
    const params: unknown[] = [];

    if (updates.name !== undefined) {
      sets.push("name = ?");
      params.push(updates.name.trim());
    }
    if (updates.color !== undefined) {
      sets.push("color = ?");
      params.push(updates.color.trim());
    }
    if (updates.logo_url !== undefined) {
      sets.push("logo_url = ?");
      params.push(updates.logo_url.trim());
    }

    if (sets.length === 0) {
      const exists = this.conn.prepare("SELECT 1 FROM teams WHERE id = ? LIMIT 1").get(teamId);
      return exists !== undefined;
    }

    params.push(teamId);
    const info = this.conn
      .prepare(`UPDATE teams SET ${sets.join(", ")} WHERE id = ?`)
      .run(...params);
    return info.changes > 0;
  }

  renameTeamReferences(oldName: string, newName: string): void {
    const oldClean = oldName.trim();
    const oldLower = oldClean.toLowerCase();
    const newClean = newName.trim();
    if (!oldLower || oldClean === newClean) {
      return;
    }

    const tx = this.conn.transaction(() => {
      const allDrivers = this.getAllDrivers();
      const updateDriverStmt = this.conn.prepare("UPDATE drivers SET team = ? WHERE id = ?");
      for (const drv of allDrivers) {
        const current = drv.team.trim();
        const lower = current.toLowerCase();
        if (lower === oldLower) {
          updateDriverStmt.run(newClean, drv.id);
        } else if (lower.startsWith(`${oldLower} [`)) {
          const suffix = current.slice(oldClean.length);
          updateDriverStmt.run(`${newClean}${suffix}`, drv.id);
        }
      }

      this.conn
        .prepare("UPDATE endurance_cars SET team_name = ? WHERE LOWER(TRIM(team_name)) = ?")
        .run(newClean, oldLower);
    });

    tx();
  }

  deleteTeam(teamId: number): boolean {
    const info = this.conn.prepare("DELETE FROM teams WHERE id = ?").run(teamId);
    return info.changes > 0;
  }

  countDriversAndCarsByTeam(teamName: string): [number, number] {
    const tClean = teamName.trim().toLowerCase();
    const rowD = this.conn
      .prepare(
        "SELECT COUNT(*) as cnt FROM drivers WHERE LOWER(TRIM(team)) = ? OR LOWER(TRIM(team)) LIKE ?",
      )
      .get(tClean, `${tClean} [%`) as { cnt: number } | undefined;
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
    const sets: string[] = [];
    const params: unknown[] = [];

    if (updates.name !== undefined) {
      sets.push("name = ?");
      params.push(updates.name.trim());
    }
    if (updates.logo_url !== undefined) {
      sets.push("logo_url = ?");
      params.push(updates.logo_url.trim());
    }
    if (updates.aspect_ratio !== undefined) {
      sets.push("aspect_ratio = ?");
      params.push(updates.aspect_ratio.trim());
    }
    if (updates.headline !== undefined) {
      sets.push("headline = ?");
      params.push(updates.headline.trim());
    }
    if (updates.subtitle !== undefined) {
      sets.push("subtitle = ?");
      params.push(updates.subtitle.trim());
    }
    if (updates.display_order !== undefined) {
      sets.push("display_order = ?");
      params.push(Math.trunc(updates.display_order));
    }
    if (updates.is_active !== undefined) {
      sets.push("is_active = ?");
      params.push(updates.is_active ? 1 : 0);
    }

    if (sets.length === 0) {
      const exists = this.conn
        .prepare("SELECT 1 FROM sponsors WHERE id = ? LIMIT 1")
        .get(sponsorId);
      return exists !== undefined;
    }

    params.push(sponsorId);
    const info = this.conn
      .prepare(`UPDATE sponsors SET ${sets.join(", ")} WHERE id = ?`)
      .run(...params);
    return info.changes > 0;
  }

  deleteSponsor(sponsorId: number): boolean {
    const info = this.conn.prepare("DELETE FROM sponsors WHERE id = ?").run(sponsorId);
    return info.changes > 0;
  }
}
