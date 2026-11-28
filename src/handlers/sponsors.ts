import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { Request, Response } from "express";
import { sponsorToDict } from "../db/database.js";
import { type AppState, getState } from "../state.js";

const UPLOAD_DIR = path.resolve("static/uploads/sponsors");
const ALLOWED_EXTENSIONS = new Set([".png", ".jpg", ".jpeg", ".webp", ".svg", ".gif"]);
const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;

function getBodyRecord(req: Request): Record<string, unknown> {
  return req.body && typeof req.body === "object"
    ? (req.body as Record<string, unknown>)
    : {};
}

function parseOptionalBool(val: unknown): boolean | undefined {
  if (val === undefined || val === null || val === "") {
    return undefined;
  }
  if (typeof val === "boolean") {
    return val;
  }
  const s = String(val).trim().toLowerCase();
  if (s === "true" || s === "1" || s === "yes" || s === "on") {
    return true;
  }
  if (s === "false" || s === "0" || s === "no" || s === "off") {
    return false;
  }
  return undefined;
}

function parseOptionalInt(val: unknown): number | undefined {
  if (val === undefined || val === null || val === "") {
    return undefined;
  }
  const n = Number.parseInt(String(val), 10);
  return Number.isFinite(n) ? n : undefined;
}

function syncSponsorsToState(state: AppState): void {
  const activeSponsors = state.db.getActiveSponsors();
  state.race_control.setSponsors(activeSponsors.map((s) => sponsorToDict(s)));
  state.broadcastState(true);
}

export function getSponsors(_req: Request, res: Response): void {
  const state = getState();
  const sponsors = state.db.getAllSponsors();
  res.json(sponsors.map((s) => sponsorToDict(s)));
}

export function addSponsor(req: Request, res: Response): void {
  const state = getState();
  const body = getBodyRecord(req);

  const cleanName = typeof body.name === "string" ? body.name.trim() : "";
  if (!cleanName) {
    res.status(400).json({ error: "Nama sponsor tidak boleh kosong" });
    return;
  }

  const cleanUrl = typeof body.logo_url === "string" ? body.logo_url.trim() : "";
  if (!cleanUrl) {
    res.status(400).json({ error: "URL atau banner gambar wajib diisi" });
    return;
  }

  const aspectRatio =
    typeof body.aspect_ratio === "string" && body.aspect_ratio.trim()
      ? body.aspect_ratio.trim()
      : "18:5";
  const headline = typeof body.headline === "string" ? body.headline.trim() : "";
  const subtitle = typeof body.subtitle === "string" ? body.subtitle.trim() : "";
  const displayOrder = parseOptionalInt(body.display_order) ?? 0;
  const isActive = parseOptionalBool(body.is_active) ?? true;

  const sponsorId = state.db.createSponsor({
    name: cleanName,
    logo_url: cleanUrl,
    aspect_ratio: aspectRatio,
    headline,
    subtitle,
    display_order: displayOrder,
    is_active: isActive,
  });

  syncSponsorsToState(state);
  const created = state.db.getSponsorById(sponsorId);
  res.json({
    status: "ok",
    message: `Sponsor '${cleanName}' berhasil ditambahkan`,
    sponsor: created ? sponsorToDict(created) : null,
  });
}

export function updateSponsor(req: Request, res: Response): void {
  const state = getState();
  const body = getBodyRecord(req);
  const sponsorId = parseOptionalInt(body.sponsor_id);

  if (sponsorId === undefined) {
    res.status(422).json({ detail: "Invalid sponsor_id" });
    return;
  }

  const existing = state.db.getSponsorById(sponsorId);
  if (!existing) {
    res.status(404).json({ error: "Sponsor tidak ditemukan" });
    return;
  }

  state.db.updateSponsor(sponsorId, {
    name: typeof body.name === "string" ? body.name.trim() : undefined,
    logo_url: typeof body.logo_url === "string" ? body.logo_url.trim() : undefined,
    aspect_ratio: typeof body.aspect_ratio === "string" ? body.aspect_ratio.trim() : undefined,
    headline: typeof body.headline === "string" ? body.headline.trim() : undefined,
    subtitle: typeof body.subtitle === "string" ? body.subtitle.trim() : undefined,
    display_order: parseOptionalInt(body.display_order),
    is_active: parseOptionalBool(body.is_active),
  });

  syncSponsorsToState(state);
  const updated = state.db.getSponsorById(sponsorId);
  res.json({
    status: "ok",
    message: "Sponsor berhasil diperbarui",
    sponsor: updated ? sponsorToDict(updated) : null,
  });
}

export function deleteSponsor(req: Request, res: Response): void {
  const state = getState();
  const body = getBodyRecord(req);
  const sponsorId = parseOptionalInt(body.sponsor_id);

  if (sponsorId === undefined) {
    res.status(422).json({ detail: "Invalid sponsor_id" });
    return;
  }

  const existing = state.db.getSponsorById(sponsorId);
  if (!existing) {
    res.status(404).json({ error: "Sponsor tidak ditemukan" });
    return;
  }

  if (existing.logo_url && existing.logo_url.startsWith("/static/uploads/sponsors/")) {
    const rawName = existing.logo_url.slice("/static/uploads/sponsors/".length).trim();
    const safeFilename = path.basename(rawName);
    const localPath = path.resolve(UPLOAD_DIR, safeFilename);
    if (localPath !== UPLOAD_DIR && localPath.startsWith(UPLOAD_DIR + path.sep)) {
      try {
        if (fs.existsSync(localPath) && fs.statSync(localPath).isFile()) {
          fs.unlinkSync(localPath);
        }
      } catch {
        // ignore unlink errors
      }
    }
  }

  state.db.deleteSponsor(sponsorId);
  syncSponsorsToState(state);
  res.json({ status: "ok", message: `Sponsor '${existing.name}' berhasil dihapus` });
}

export function uploadSponsorImage(req: Request, res: Response): void {
  const file = req.file;
  if (!file || !file.originalname) {
    res.status(400).json({ error: "File tidak valid" });
    return;
  }

  const ext = path.extname(file.originalname).toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    res.status(400).json({
      error: `Format file tidak didukung (${ext}). Gunakan PNG, JPG, WEBP, atau SVG.`,
    });
    return;
  }

  if (file.size > MAX_UPLOAD_BYTES || file.buffer.length > MAX_UPLOAD_BYTES) {
    res.status(400).json({ error: "Ukuran file maksimal 15MB" });
    return;
  }

  fs.mkdirSync(UPLOAD_DIR, { recursive: true });

  const stem = path.basename(file.originalname, ext);
  const baseName = stem.replace(/[^a-zA-Z0-9_-]/g, "_");
  const hex6 = crypto.randomBytes(3).toString("hex");
  const uniqueFilename = `sponsor_${Math.floor(Date.now() / 1000)}_${hex6}_${baseName}${ext}`;
  const destPath = path.resolve(UPLOAD_DIR, uniqueFilename);

  if (destPath === UPLOAD_DIR || !destPath.startsWith(UPLOAD_DIR + path.sep)) {
    res.status(400).json({ error: "Nama file tidak valid" });
    return;
  }

  fs.writeFileSync(destPath, file.buffer);

  res.json({
    status: "ok",
    url: `/static/uploads/sponsors/${uniqueFilename}`,
    filename: uniqueFilename,
  });
}
