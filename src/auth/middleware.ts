import type { NextFunction, Request, Response } from "express";
import { getState } from "../state.js";
import type { SessionUser } from "./session.js";

export const SESSION_COOKIE_NAME = "session_id";

export interface AuthenticatedRequest extends Request {
  sessionUser?: SessionUser;
}

function isApiRequest(req: Request): boolean {
  const reqPath = req.path;
  if (reqPath.startsWith("/api/") || reqPath === "/set_flag") {
    return true;
  }
  const accept = req.headers.accept ?? "";
  return accept.includes("application/json");
}

export function getSessionUser(req: Request): SessionUser | null {
  const state = getState();
  const cookies = req.cookies as Record<string, string | undefined> | undefined;
  const sessionId = cookies?.[SESSION_COOKIE_NAME];
  if (!sessionId) {
    return null;
  }

  const user = state.sessions.get(sessionId);
  if (!user) {
    return null;
  }

  if (user.isExpired()) {
    state.sessions.delete(sessionId);
    return null;
  }

  return user;
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const user = getSessionUser(req);
  if (!user) {
    if (isApiRequest(req)) {
      res.status(401).json({ detail: "Authentication required" });
      return;
    }
    res.redirect(302, "/login");
    return;
  }
  (req as AuthenticatedRequest).sessionUser = user;
  next();
}

export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const user = getSessionUser(req);
  const api = isApiRequest(req);

  if (!user) {
    if (api) {
      res.status(401).json({ detail: "Authentication required" });
      return;
    }
    res.redirect(302, "/login");
    return;
  }

  if (user.role !== "admin") {
    if (api) {
      res.status(403).json({ detail: "Admin role required" });
      return;
    }
    res.redirect(302, "/driver_hud");
    return;
  }

  (req as AuthenticatedRequest).sessionUser = user;
  next();
}

export function getClientIp(req: Request): string {
  return req.socket.remoteAddress || req.ip || "unknown";
}
