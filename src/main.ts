import fs from "node:fs";
import http from "node:http";
import type { Duplex } from "node:stream";
import cookieParser from "cookie-parser";
import express, { type NextFunction, type Request, type Response } from "express";
import { WebSocketServer } from "ws";
import { Database, sponsorToDict } from "./db/database.js";
import { handleCefWebSocket, handleMainWebSocket } from "./handlers/ws.js";
import { registerRoutes } from "./routes.js";
import { initState } from "./state.js";

const SUSPICIOUS_PROBE_SUBSTRINGS = [
  ".env",
  "wp-",
  "graphql",
  "proc/self",
  "serviceaccount",
  "credentials",
  "firebase",
  ".bashrc",
  "server.key",
  "key.pem",
  ".php",
  "rclone",
  "/..",
  "../",
  "dockerenv",
];

const EMBEDDABLE_PREFIXES = [
  "/driver_hud",
  "/speedometer",
  "/live_hud",
  "/scoreboard",
  "/cef",
  "/qualifying",
  "/practice",
  "/pratice",
  "/endurance",
  "/static",
  "/assets",
];

function getPort(): number {
  const parsed = Number.parseInt(process.env.PORT ?? "6767", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 6767;
}

function securityAndCorsMiddleware(req: Request, res: Response, next: NextFunction): void {
  let decodedPath = req.path;
  try {
    decodedPath = decodeURIComponent(req.path);
  } catch {
    decodedPath = req.path;
  }
  const pathLower = `${req.path.toLowerCase()} ${decodedPath.toLowerCase()} ${req.originalUrl.toLowerCase()}`;

  if (SUSPICIOUS_PROBE_SUBSTRINGS.some((probe) => pathLower.includes(probe))) {
    res.status(404).end();
    return;
  }

  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-XSS-Protection", "1; mode=block");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");

  const isEmbeddable = EMBEDDABLE_PREFIXES.some((prefix) => req.path.startsWith(prefix));
  if (!isEmbeddable) {
    res.setHeader("X-Frame-Options", "SAMEORIGIN");
  }

  const origin = req.headers.origin;
  if (origin) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Access-Control-Allow-Credentials", "true");
    res.setHeader("Vary", "Origin");
  } else {
    res.setHeader("Access-Control-Allow-Origin", "*");
  }
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
  res.setHeader(
    "Access-Control-Allow-Headers",
    typeof req.headers["access-control-request-headers"] === "string"
      ? req.headers["access-control-request-headers"]
      : "Content-Type, Authorization, X-Requested-With",
  );

  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }

  next();
}

async function autoLoadTrackDef(loadTrack: (raw: string) => string): Promise<void> {
  const trackPaths = [
    "static/trackdef.json",
    "frontend/dist/trackdef.json",
    "frontend/public/static/trackdef.json",
  ];

  for (const tp of trackPaths) {
    if (fs.existsSync(tp)) {
      try {
        const trackJson = fs.readFileSync(tp, "utf-8");
        const trackName = loadTrack(trackJson);
        console.log(`[TRACK] Auto-loaded track definition '${trackName}' from ${tp}`);
        return;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        console.log(`[TRACK] Warning: Could not auto-load track from ${tp}: ${msg}`);
      }
    }
  }

  const cdnTrackUrl =
    "https://cdn.jsdelivr.net/gh/rahulbhatara/samcjgv-tools@main/assets/trackdef.json";
  try {
    const response = await fetch(cdnTrackUrl, {
      headers: { "User-Agent": "SAMC-RaceRoom/3.0" },
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const trackJson = await response.text();
    const trackName = loadTrack(trackJson);
    console.log(`[TRACK] Auto-loaded track definition '${trackName}' from CDN (${cdnTrackUrl})`);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.log(`[TRACK] Info: CDN trackdef auto-load skipped or unavailable: ${msg}`);
  }
}

async function bootstrap(): Promise<void> {
  const dbPath = process.env.DB_PATH || "raceroom.db";
  const db = new Database(dbPath);
  db.connect();
  db.init();

  const state = initState(db);

  // Auto-load drivers from database on startup (preserving photo_url)
  try {
    const dbDrivers = db.getAllDrivers();
    if (dbDrivers.length > 0) {
      for (const d of dbDrivers) {
        state.race_control.addDriver(
          d.number,
          d.name,
          d.team,
          d.color,
          d.grid_position,
          d.photo_url,
        );
      }
      console.log(`[DB] Loaded ${dbDrivers.length} drivers from database`);
    }
  } catch (err) {
    console.log(`[DB] Warning: Could not load drivers: ${err instanceof Error ? err.message : String(err)}`);
  }

  // Auto-load endurance cars from database on startup
  try {
    const dbEnduranceCars = db.getAllEnduranceCars();
    if (dbEnduranceCars.length > 0) {
      state.race_control.endurance.loadCars(dbEnduranceCars);
      console.log(`[DB] Loaded ${dbEnduranceCars.length} endurance cars from database`);
    }
  } catch (err) {
    console.log(
      `[DB] Warning: Could not load endurance cars: ${err instanceof Error ? err.message : String(err)}`,
    );
  }

  // Auto-load teams and dynamic logos from database on startup
  try {
    const dbTeams = db.getAllTeams();
    if (dbTeams.length > 0) {
      const teamLogos: Record<string, string> = {};
      for (const t of dbTeams) {
        if (t.logo_url) {
          teamLogos[t.name] = t.logo_url;
        }
      }
      state.race_control.setTeamLogos(teamLogos);
      console.log(
        `[DB] Loaded ${dbTeams.length} teams from database (${Object.keys(teamLogos).length} logos)`,
      );
    }
  } catch (err) {
    console.log(`[DB] Warning: Could not load teams: ${err instanceof Error ? err.message : String(err)}`);
  }

  // Auto-load active sponsors from database on startup
  try {
    const dbSponsors = db.getActiveSponsors();
    if (dbSponsors.length > 0) {
      state.race_control.setSponsors(dbSponsors.map((s) => sponsorToDict(s)));
      console.log(`[DB] Loaded ${dbSponsors.length} active sponsors from database`);
    }
  } catch (err) {
    console.log(
      `[DB] Warning: Could not load sponsors: ${err instanceof Error ? err.message : String(err)}`,
    );
  }

  await autoLoadTrackDef((raw) => state.race_control.loadTrackDef(raw));

  // Start realtime broadcaster loop
  state.broadcaster.start();

  // Create Express application
  const app = express();
  app.disable("x-powered-by");
  app.use(securityAndCorsMiddleware);
  app.use(cookieParser());
  app.use(express.json({ limit: "10mb" }));
  app.use(express.urlencoded({ extended: true, limit: "10mb" }));
  app.use(express.text({ type: ["text/*", "application/octet-stream"], limit: "10mb" }));

  registerRoutes(app);

  // Error fallback middleware (avoid leaking stack traces)
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (
      err &&
      typeof err === "object" &&
      "status" in err &&
      typeof (err as { status: unknown }).status === "number"
    ) {
      const status = (err as { status: number }).status;
      res.status(status).json({ error: "Invalid request payload" });
      return;
    }
    console.error("[HTTP] Unhandled error:", err);
    res.status(500).json({ error: "Internal server error" });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true, maxPayload: 4 * 1024 * 1024 });

  server.on("upgrade", (req: http.IncomingMessage, socket: Duplex, head: Buffer) => {
    let pathname = "";
    try {
      const url = new URL(req.url ?? "/", "http://localhost");
      pathname = url.pathname;
    } catch {
      socket.destroy();
      return;
    }

    if (pathname === "/ws" || pathname === "/ws/") {
      wss.handleUpgrade(req, socket, head, (ws) => {
        handleMainWebSocket(ws, req);
      });
      return;
    }

    if (pathname === "/ws_cef" || pathname === "/ws_cef/") {
      wss.handleUpgrade(req, socket, head, (ws) => {
        handleCefWebSocket(ws);
      });
      return;
    }

    socket.destroy();
  });

  const port = getPort();
  server.listen(port, "0.0.0.0", () => {
    console.log(`SAMC RaceRoom v3 (TypeScript) listening on :${port}`);
  });

  let shuttingDown = false;
  const shutdown = (signal: string): void => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[SHUTDOWN] Received ${signal}, closing server...`);
    state.broadcaster.stop();
    wss.close();
    server.close(() => {
      state.race_control.close();
      db.close();
      process.exit(0);
    });
    setTimeout(() => {
      state.race_control.close();
      db.close();
      process.exit(0);
    }, 3000).unref();
  };

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
}

bootstrap().catch((err) => {
  console.error("[FATAL] Failed to start SAMC RaceRoom backend:", err);
  process.exit(1);
});
