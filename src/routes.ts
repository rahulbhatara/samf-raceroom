import fs from "node:fs";
import path from "node:path";
import express, { type Express, type NextFunction, type Request, type Response } from "express";
import multer from "multer";
import * as authHandlers from "./auth/handlers.js";
import { requireAdmin, requireAuth } from "./auth/middleware.js";
import * as debugHandlers from "./handlers/debug.js";
import * as driverHandlers from "./handlers/drivers.js";
import * as enduranceHandlers from "./handlers/endurance.js";
import * as flagHandlers from "./handlers/flags.js";
import * as penaltyHandlers from "./handlers/penalties.js";
import * as qualifyingHandlers from "./handlers/qualifying.js";
import * as rcHandlers from "./handlers/raceControl.js";
import * as raceV2Handlers from "./handlers/raceV2.js";
import * as spectatorHandlers from "./handlers/spectators.js";
import * as sponsorHandlers from "./handlers/sponsors.js";
import * as teamHandlers from "./handlers/teams.js";
import * as userHandlers from "./handlers/users.js";

const VALID_STATIC_EXTS = new Set([
  ".png",
  ".jpg",
  ".jpeg",
  ".svg",
  ".gif",
  ".webp",
  ".ttf",
  ".woff",
  ".woff2",
  ".json",
  ".css",
  ".js",
  ".ico",
]);

const NO_CACHE_HEADERS: Record<string, string> = {
  "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
  Pragma: "no-cache",
  Expires: "0",
};

const multipartFields = multer().none();

const sponsorUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
});

function handleSponsorFileUpload(req: Request, res: Response, next: NextFunction): void {
  sponsorUpload.single("file")(req, res, (err: unknown) => {
    if (err instanceof multer.MulterError) {
      if (err.code === "LIMIT_FILE_SIZE") {
        res.status(400).json({ error: "Ukuran file maksimal 15MB" });
        return;
      }
      res.status(400).json({ error: err.message });
      return;
    }
    if (err) {
      res.status(400).json({ error: "Upload gagal" });
      return;
    }
    next();
  });
}

function serveSpa(_req: Request, res: Response): void {
  const distIndex = path.resolve("frontend/dist/index.html");
  if (fs.existsSync(distIndex)) {
    res.type("html").send(fs.readFileSync(distIndex, "utf-8"));
    return;
  }
  res
    .status(200)
    .type("html")
    .send(
      "<!DOCTYPE html><html><head><title>Race Director Dashboard - RaceRoom</title></head><body><h1>SAMC RaceRoom</h1><p>Frontend dist not found. Please run 'npm run build' inside frontend directory.</p></body></html>",
    );
}

function sendNoCacheStaticFile(res: Response, relativePath: string): void {
  const absPath = path.resolve(relativePath);
  for (const [k, v] of Object.entries(NO_CACHE_HEADERS)) {
    res.setHeader(k, v);
  }
  res.sendFile(absPath);
}

export function registerRoutes(app: Express): void {
  // ─── Auth routes ────────────────────────────────────────────────────
  app.get("/login", authHandlers.loginPage);
  app.post("/auth/login", authHandlers.loginHandler);
  app.post("/auth/logout", authHandlers.logoutHandler);

  // ─── API Endpoints - Race Data ──────────────────────────────────────
  app.get("/race_data", rcHandlers.getRaceData);
  app.get("/driver_hud_data", rcHandlers.getDriverHudData);
  app.get("/api/statistik", rcHandlers.getLiveStatistics);
  app.get("/api/stats", rcHandlers.getLiveStatistics);
  app.get("/api/me", requireAuth, rcHandlers.getMe);
  app.get("/api/debug/online", rcHandlers.debugOnline);

  // ─── API Endpoints - User Management ────────────────────────────────
  app.post("/api/users/add", requireAdmin, userHandlers.addUser);
  app.get("/api/users", requireAdmin, userHandlers.getUsers);
  app.post("/api/users/delete", requireAdmin, userHandlers.deleteUser);

  // ─── API Endpoints - Drivers ────────────────────────────────────────
  app.get("/api/drivers", driverHandlers.getDrivers);
  app.post("/api/drivers/add", requireAdmin, driverHandlers.addDriver);
  app.post("/api/drivers/update", requireAdmin, driverHandlers.updateDriver);
  app.post("/api/drivers/remove", requireAdmin, driverHandlers.removeDriver);
  app.post("/api/drivers/clear", requireAdmin, driverHandlers.clearDrivers);
  app.get("/api/drivers/reload", requireAdmin, driverHandlers.reloadDriversFromDb);

  // ─── API Endpoints - Penalties ──────────────────────────────────────
  app.post("/api/drivers/penalty", requireAdmin, penaltyHandlers.applyPenalty);
  app.post("/api/drivers/give_back", requireAdmin, penaltyHandlers.giveBackWarning);
  app.post("/api/drivers/give_back_penalty", requireAdmin, penaltyHandlers.giveBackToPenalty);
  app.post("/api/drivers/black_flag", requireAdmin, penaltyHandlers.setBlackFlag);

  // ─── API Endpoints - Race Control ───────────────────────────────────
  app.post("/set_flag", requireAdmin, flagHandlers.setFlag);
  app.post("/api/control/start_sequence", requireAdmin, rcHandlers.startSequence);
  app.post("/api/control/end_race", requireAdmin, rcHandlers.endRace);
  app.post("/api/control/reset", requireAdmin, rcHandlers.resetRace);
  app.post("/api/control/focus", requireAdmin, rcHandlers.setBroadcastFocus);
  app.post("/api/control/graphics", requireAdmin, rcHandlers.setGraphicsActive);
  app.post("/api/control/grid", requireAdmin, rcHandlers.setBroadcastGrid);
  app.post("/api/control/grid_title", requireAdmin, rcHandlers.setGridTitle);
  app.post("/api/log/clear", requireAdmin, rcHandlers.clearLog);

  // ─── API Endpoints - Race Control v2 ────────────────────────────────
  app.post("/api/race/upload_trackdef", requireAdmin, raceV2Handlers.uploadTrackdef);
  app.get("/api/race/trackdef", raceV2Handlers.getTrackdef);
  app.post("/api/race/set_grid", requireAdmin, raceV2Handlers.setGrid);
  app.post("/api/race/restart", requireAdmin, raceV2Handlers.restartRaceV2);
  app.post("/api/race/reset_penalties", requireAdmin, raceV2Handlers.resetPenalties);
  app.post("/api/telemetry", raceV2Handlers.receiveTelemetry);
  app.get("/api/race/session", raceV2Handlers.getRaceSession);
  app.post("/api/scoreboard/update", raceV2Handlers.updateScoreboard);

  // ─── API Endpoints - Qualifying ─────────────────────────────────────
  app.post("/api/qualifying_event", requireAdmin, qualifyingHandlers.qualifyingEvent);

  // ─── API Endpoints - WEC Endurance ──────────────────────────────────
  app.get("/api/endurance/cars", enduranceHandlers.getEnduranceCars);
  app.post("/api/endurance/cars/add", requireAdmin, enduranceHandlers.addEnduranceCar);
  app.post("/api/endurance/cars/update", requireAdmin, enduranceHandlers.updateEnduranceCar);
  app.post("/api/endurance/cars/delete", requireAdmin, enduranceHandlers.deleteEnduranceCar);
  app.post("/api/endurance/cars/clear", requireAdmin, enduranceHandlers.clearEnduranceCars);
  app.post("/api/endurance/swap", requireAdmin, enduranceHandlers.manualDriverSwap);
  app.post("/api/endurance/set_session", enduranceHandlers.setSessionMode);
  app.get("/api/endurance/reload", requireAdmin, enduranceHandlers.reloadEnduranceCars);

  // ─── Debug endpoints ────────────────────────────────────────────────
  app.get("/api/debug/state", requireAdmin, debugHandlers.getDebugState);
  app.post("/api/debug/block", requireAdmin, debugHandlers.blockConnection);
  app.post("/api/debug/unblock", requireAdmin, debugHandlers.unblockConnection);

  // ─── Protected / SPA pages ──────────────────────────────────────────
  app.get(["/dashboard", "/dashboard/"], requireAdmin, serveSpa);
  app.get(["/director", "/director/"], requireAdmin, serveSpa);
  app.get(
    ["/obs", "/obs/", "/broadcast", "/broadcast/", "/statistik", "/statistik/", "/stats", "/stats/"],
    serveSpa,
  );

  // ─── Pure Standalone CEF Overlays (Zero-Freeze FiveM) ───────────────
  app.get(
    ["/driver_hud", "/driver_hud/", "/speedometer", "/speedometer/", "/live_hud", "/live_hud/"],
    (_req, res) => sendNoCacheStaticFile(res, "static/driver_hud.html"),
  );

  app.get(
    [
      "/scoreboard",
      "/scoreboard/",
      "/cef",
      "/scoreboard_cef",
      "/scoreboard_cef/",
      "/qualifying",
      "/qualifying/",
      "/qualifying_cef",
      "/qualifying_cef/",
      "/practice",
      "/practice/",
      "/practice_cef",
      "/practice_cef/",
      "/pratice",
      "/pratice/",
      "/pratice_cef",
      "/pratice_cef/",
    ],
    (_req, res) => sendNoCacheStaticFile(res, "static/scoreboard.html"),
  );

  app.get(["/endurance", "/endurance/", "/endurance_cef", "/endurance_cef/"], (_req, res) =>
    sendNoCacheStaticFile(res, "static/endurance.html"),
  );

  app.get("/favicon.ico", (_req, res) => {
    res.status(204).end();
  });

  // ─── API Endpoints - Spectator Tickets & Chat ───────────────────────
  app.get("/api/spectators", requireAdmin, spectatorHandlers.getSpectators);
  app.post("/api/spectators/add", requireAdmin, spectatorHandlers.addSpectator);
  app.post("/api/spectators/batch", requireAdmin, spectatorHandlers.batchAddSpectators);
  app.post("/api/spectators/delete", requireAdmin, spectatorHandlers.deleteSpectator);
  app.get("/api/chat/all", requireAdmin, spectatorHandlers.getChats);
  app.post("/api/chat/delete", requireAdmin, spectatorHandlers.deleteChat);
  app.post("/api/chat/clear_all", requireAdmin, spectatorHandlers.clearAllChats);
  app.post("/api/chat/clear_user", requireAdmin, spectatorHandlers.clearUserChats);

  // ─── API Endpoints - Teams Management ───────────────────────────────
  app.get("/api/teams", teamHandlers.getTeams);
  app.post("/api/teams/add", requireAdmin, multipartFields, teamHandlers.addTeam);
  app.post("/api/teams/update", requireAdmin, multipartFields, teamHandlers.updateTeam);
  app.post("/api/teams/delete", requireAdmin, multipartFields, teamHandlers.deleteTeam);

  // ─── API Endpoints - Sponsor Banners Management ─────────────────────
  app.get("/api/sponsors", sponsorHandlers.getSponsors);
  app.post("/api/sponsors/add", requireAdmin, multipartFields, sponsorHandlers.addSponsor);
  app.post("/api/sponsors/update", requireAdmin, multipartFields, sponsorHandlers.updateSponsor);
  app.post("/api/sponsors/delete", requireAdmin, multipartFields, sponsorHandlers.deleteSponsor);
  app.post(
    "/api/sponsors/upload",
    requireAdmin,
    handleSponsorFileUpload,
    sponsorHandlers.uploadSponsorImage,
  );

  // ─── Static & CDN Asset Serving ─────────────────────────────────────
  const frontendAssetsDir = path.resolve("frontend/dist/assets");
  const frontendAssetsStatic = express.static(frontendAssetsDir);
  app.use("/assets", (req, res, next) => {
    if (fs.existsSync(frontendAssetsDir)) {
      frontendAssetsStatic(req, res, next);
      return;
    }
    next();
  });

  // Serve local team upload files if present
  app.get("/static/team/uploads/:filename", (req, res) => {
    const filename = path.basename(req.params.filename || "");
    const uploadRoot = path.resolve("static/team/uploads");
    const localUpload = path.resolve(uploadRoot, filename);
    if (
      filename &&
      !filename.startsWith(".") &&
      localUpload.startsWith(uploadRoot + path.sep) &&
      fs.existsSync(localUpload) &&
      fs.statSync(localUpload).isFile()
    ) {
      res.sendFile(localUpload);
      return;
    }
    res.status(404).json({ detail: "Team upload not found" });
  });

  // Serve confined local files under static/
  app.get("/static/*", (req, res) => {
    const params = req.params as Record<string, string | undefined>;
    const rawFilePath = params[0] ?? "";
    const staticRoot = path.resolve("static");
    const safeRel = rawFilePath.replace(/^[/\\]+/, "");

    try {
      const localPath = path.resolve(staticRoot, safeRel);
      if (localPath !== staticRoot && !localPath.startsWith(staticRoot + path.sep)) {
        res.status(403).json({ detail: "Access denied" });
        return;
      }
      const ext = path.extname(localPath).toLowerCase();
      if (
        VALID_STATIC_EXTS.has(ext) &&
        fs.existsSync(localPath) &&
        fs.statSync(localPath).isFile()
      ) {
        res.sendFile(localPath);
        return;
      }
    } catch {
      res.status(400).json({ detail: "Invalid path" });
      return;
    }

    res.status(404).json({ detail: "Static asset not found" });
  });

  // Direct fallbacks for root font & track definition requests in CEF
  app.get("/trackdef.json", (_req, res) => {
    const localTrack = path.resolve("static/trackdef.json");
    if (fs.existsSync(localTrack) && fs.statSync(localTrack).isFile()) {
      res.type("application/json").sendFile(localTrack);
      return;
    }
    res.status(404).json({ detail: "Track definition not found" });
  });

  const localFontFiles: Record<string, string> = {
    "/Formula1-Bold_web_0.ttf": "static/assets/formula1-bold.ttf",
    "/Formula1-Regular_web_0.ttf": "static/assets/formula1-regular.ttf",
    "/digital7-mono.ttf": "static/assets/digital7-mono.ttf",
    "/orbitron.ttf": "static/assets/orbitron.ttf",
  };

  for (const [fontPath, relFile] of Object.entries(localFontFiles)) {
    app.get(fontPath, (_req, res) => {
      const absFont = path.resolve(relFile);
      if (fs.existsSync(absFont) && fs.statSync(absFont).isFile()) {
        res.sendFile(absFont);
        return;
      }
      res.status(404).json({ detail: "Font asset not found" });
    });
  }

  // ─── Root redirect to login ─────────────────────────────────────────
  app.get("/", (_req, res) => {
    res.redirect(302, "/login");
  });
}
