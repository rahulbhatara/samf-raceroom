import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { CookieOptions, Request, Response } from "express";
import { getState } from "../state.js";
import { getClientIp, getSessionUser, SESSION_COOKIE_NAME } from "./middleware.js";
import { SessionUser } from "./session.js";

const failedAttempts = new Map<string, number[]>();
const MAX_FAILED_ATTEMPTS = 5;
const RATE_LIMIT_WINDOW_SECS = 60.0;
const MAX_TRACKED_IPS = 1000;

function pruneStaleIps(now: number): void {
  for (const [ip, timestamps] of failedAttempts.entries()) {
    const fresh = timestamps.filter((t) => now - t < RATE_LIMIT_WINDOW_SECS);
    if (fresh.length === 0) failedAttempts.delete(ip);
    else failedAttempts.set(ip, fresh);
  }
}

function isRateLimited(ip: string): boolean {
  const now = Date.now() / 1000;
  const existing = failedAttempts.get(ip);
  if (!existing) return false;
  const fresh = existing.filter((t) => now - t < RATE_LIMIT_WINDOW_SECS);
  if (fresh.length === 0) {
    failedAttempts.delete(ip);
    return false;
  }
  failedAttempts.set(ip, fresh);
  return fresh.length >= MAX_FAILED_ATTEMPTS;
}

function recordFailedAttempt(ip: string): void {
  const now = Date.now() / 1000;
  if (failedAttempts.size >= MAX_TRACKED_IPS) {
    pruneStaleIps(now);
    while (failedAttempts.size >= MAX_TRACKED_IPS) {
      const oldest = failedAttempts.keys().next().value;
      if (oldest === undefined) break;
      failedAttempts.delete(oldest);
    }
  }
  const fresh = (failedAttempts.get(ip) ?? []).filter((t) => now - t < RATE_LIMIT_WINDOW_SECS);
  fresh.push(now);
  failedAttempts.set(ip, fresh);
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function loginErrorPage(error: string): string {
  const safeError = escapeHtml(error);
  return `<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <title>Login - SAMC Race Control</title>
    <style>
        body { font-family: 'Segoe UI', sans-serif; background: linear-gradient(135deg, #0a1628 0%, #1a2a40 100%); color: #fff; display: flex; justify-content: center; align-items: center; height: 100vh; margin: 0; }
        .login-box { background: rgba(30,35,45,0.95); padding: 40px; border-radius: 16px; text-align: center; box-shadow: 0 8px 32px rgba(0,0,0,0.3); min-width: 320px; }
        h1 { margin-bottom: 30px; font-size: 28px; }
        .error { background: #dc2626; color: white; padding: 12px; border-radius: 8px; margin-bottom: 20px; }
        input { padding: 14px; font-size: 16px; border-radius: 8px; border: 1px solid #444; background: #1a2a40; color: #fff; width: 100%; margin-bottom: 15px; box-sizing: border-box; }
        input:focus { outline: none; border-color: #F59E0B; }
        button { padding: 14px 40px; font-size: 16px; border-radius: 8px; border: none; background: linear-gradient(135deg, #F59E0B, #d97706); color: #000; cursor: pointer; font-weight: bold; width: 100%; }
        button:hover { background: linear-gradient(135deg, #d97706, #b45309); }
    </style>
</head>
<body>
    <div class="login-box">
        <h1>🏁 Race Control</h1>
        <div class="error">${safeError}</div>
        <form method="POST" action="/auth/login">
            <input type="text" name="username" placeholder="Username" required>
            <input type="password" name="password" placeholder="Password" required>
            <button type="submit">Login</button>
        </form>
    </div>
</body>
</html>`;
}

function sessionCookieOptions(req: Request): CookieOptions {
  const env = (process.env.ENVIRONMENT ?? "").toLowerCase();
  const isSecure =
    req.protocol === "https" ||
    req.headers["x-forwarded-proto"] === "https" ||
    env === "production" ||
    env === "prod";
  return {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure: isSecure,
  };
}

export function loginPage(req: Request, res: Response): void {
  const user = getSessionUser(req);
  if (user) {
    res.redirect(302, user.role === "admin" ? "/dashboard" : "/driver_hud");
    return;
  }

  const distIndex = path.resolve("frontend/dist/index.html");
  if (fs.existsSync(distIndex)) {
    res.status(200).type("html").send(fs.readFileSync(distIndex, "utf-8"));
    return;
  }

  res.status(200).type("html").send("<h1>SAMC RaceRoom</h1><p>Frontend dist not found</p>");
}

export function loginHandler(req: Request, res: Response): void {
  const state = getState();
  const ip = getClientIp(req);

  if (isRateLimited(ip)) {
    res
      .status(429)
      .type("html")
      .send(loginErrorPage("Too many failed attempts. Please try again in 1 minute."));
    return;
  }

  const body = (req.body ?? {}) as Record<string, unknown>;
  const username = typeof body.username === "string" ? body.username : "";
  const password = typeof body.password === "string" ? body.password : "";

  if (!username || !password) {
    recordFailedAttempt(ip);
    res.status(200).type("html").send(loginErrorPage("Invalid username or password"));
    return;
  }

  const user = state.db.getUserByUsername(username);
  if (!user || !state.db.verifyUserPassword(user, password)) {
    recordFailedAttempt(ip);
    res.status(200).type("html").send(loginErrorPage("Invalid username or password"));
    return;
  }

  failedAttempts.delete(ip);

  // Prune expired sessions so in-memory session storage remains bounded.
  for (const [sid, sess] of state.sessions.entries()) {
    if (sess.isExpired()) state.sessions.delete(sid);
  }

  const sessionId = crypto.randomUUID();
  state.sessions.set(
    sessionId,
    new SessionUser({
      user_id: user.id,
      username: user.username,
      role: user.role,
      driver_number: user.driver_number,
    }),
  );

  res.cookie(SESSION_COOKIE_NAME, sessionId, {
    ...sessionCookieOptions(req),
    maxAge: 86400 * 1000,
  });
  res.redirect(302, user.role === "admin" ? "/dashboard" : "/driver_hud");
}

export function logoutHandler(req: Request, res: Response): void {
  const state = getState();
  const cookies = req.cookies as Record<string, string | undefined> | undefined;
  const sessionId = cookies?.[SESSION_COOKIE_NAME];
  if (sessionId) {
    state.sessions.delete(sessionId);
  }
  res.clearCookie(SESSION_COOKIE_NAME, sessionCookieOptions(req));
  res.redirect(302, "/login");
}
