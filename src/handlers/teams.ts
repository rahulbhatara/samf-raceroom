import type { Request, Response } from "express";
import { getState } from "../state.js";

const DEFAULT_LOGO_URL =
  "https://cdn.jsdelivr.net/gh/rahulbhatara/samcjgv-tools@main/assets/logo_samc.png";

function getBodyRecord(req: Request): Record<string, unknown> {
  return req.body && typeof req.body === "object"
    ? (req.body as Record<string, unknown>)
    : {};
}

export function getTeams(_req: Request, res: Response): void {
  const state = getState();
  const teams = state.db.getAllTeams();
  const result = teams.map((t) => {
    const [driversCount, carsCount] = state.db.countDriversAndCarsByTeam(t.name);
    return {
      id: t.id,
      name: t.name,
      color: t.color,
      logo_url: t.logo_url,
      created_at: t.created_at,
      drivers_count: driversCount,
      cars_count: carsCount,
    };
  });
  res.json(result);
}

export function addTeam(req: Request, res: Response): void {
  const state = getState();
  const body = getBodyRecord(req);
  const rawName = typeof body.name === "string" ? body.name : "";
  const rawColor = typeof body.color === "string" ? body.color : "#E10600";
  const rawLogoUrl = typeof body.logo_url === "string" ? body.logo_url : "";

  const cleanName = rawName.trim();
  if (!cleanName) {
    res.status(400).json({ error: "Nama tim tidak boleh kosong" });
    return;
  }

  const existing = state.db.getTeamByName(cleanName);
  if (existing) {
    res.status(400).json({ error: `Tim '${cleanName}' sudah terdaftar` });
    return;
  }

  const finalLogoUrl = rawLogoUrl.trim() || DEFAULT_LOGO_URL;
  const teamId = state.db.createTeam(cleanName, rawColor.trim() || "#E10600", finalLogoUrl);

  state.race_control.setTeamLogo(cleanName, finalLogoUrl);
  state.broadcastState();

  const createdTeam = state.db.getTeamById(teamId);
  res.json({
    status: "ok",
    message: `Tim '${cleanName}' berhasil ditambahkan`,
    team: createdTeam,
  });
}

export function updateTeam(req: Request, res: Response): void {
  const state = getState();
  const body = getBodyRecord(req);

  const teamId = Number.parseInt(String(body.team_id ?? ""), 10);
  if (!Number.isFinite(teamId)) {
    res.status(422).json({ detail: "Invalid team_id" });
    return;
  }

  const team = state.db.getTeamById(teamId);
  if (!team) {
    res.status(404).json({ error: `Tim dengan ID ${teamId} tidak ditemukan` });
    return;
  }

  const rawName = typeof body.name === "string" ? body.name : "";
  const rawColor = typeof body.color === "string" ? body.color : team.color;
  const cleanName = rawName.trim();
  if (!cleanName) {
    res.status(400).json({ error: "Nama tim tidak boleh kosong" });
    return;
  }

  const nameCheck = state.db.getTeamByName(cleanName);
  if (nameCheck && nameCheck.id !== teamId) {
    res.status(400).json({ error: `Nama tim '${cleanName}' sudah digunakan tim lain` });
    return;
  }

  let newLogoUrl = team.logo_url;
  if (Object.prototype.hasOwnProperty.call(body, "logo_url")) {
    const rawLogo = body.logo_url;
    newLogoUrl = rawLogo !== null && rawLogo !== undefined ? String(rawLogo).trim() : "";
  }

  const oldTeamName = team.name;
  const cleanColor = rawColor.trim();
  state.db.updateTeam(teamId, {
    name: cleanName,
    color: cleanColor,
    logo_url: newLogoUrl,
  });

  if (oldTeamName.toLowerCase() !== cleanName.toLowerCase()) {
    // Keep SQLite drivers & endurance_cars synchronized with renamed team
    state.db.renameTeamReferences(oldTeamName, cleanName);
    state.race_control.removeTeamLogo(oldTeamName);

    const oldLower = oldTeamName.toLowerCase();
    for (const d of state.race_control.drivers.values()) {
      const dTeamLower = d.team.toLowerCase();
      if (dTeamLower === oldLower) {
        d.team = cleanName;
        d.color = cleanColor;
      } else if (dTeamLower.startsWith(`${oldLower} [`)) {
        const bracketIdx = d.team.indexOf("[");
        const classPart = bracketIdx >= 0 ? d.team.slice(bracketIdx) : "";
        d.team = `${cleanName} ${classPart}`;
        d.color = cleanColor;
      }
    }

    for (const car of state.race_control.endurance.cars.values()) {
      if (car.team_name.trim().toLowerCase() === oldLower) {
        car.team_name = cleanName;
        car.color = cleanColor;
      }
    }
  }

  state.race_control.setTeamLogo(cleanName, newLogoUrl);
  state.broadcastState();
  res.json({ status: "ok", message: `Tim '${cleanName}' berhasil diperbarui` });
}

export function deleteTeam(req: Request, res: Response): void {
  const state = getState();
  const body = getBodyRecord(req);
  const teamId = Number.parseInt(String(body.team_id ?? "0"), 10);

  if (!Number.isFinite(teamId) || teamId <= 0) {
    res.status(400).json({ error: "ID tim tidak valid" });
    return;
  }

  const team = state.db.getTeamById(teamId);
  if (!team) {
    res.status(404).json({ error: `Tim dengan ID ${teamId} tidak ditemukan` });
    return;
  }

  const [dCnt, cCnt] = state.db.countDriversAndCarsByTeam(team.name);
  if (dCnt > 0 || cCnt > 0) {
    const details: string[] = [];
    if (dCnt > 0) details.push(`${dCnt} driver`);
    if (cCnt > 0) details.push(`${cCnt} mobil WEC`);
    const usageStr = details.join(" dan ");
    res.status(400).json({
      error: `Tidak dapat menghapus tim '${team.name}'. Terdapat ${usageStr} yang sedang terikat ke tim ini. Hapus atau pindahkan driver/mobil tersebut terlebih dahulu.`,
    });
    return;
  }

  state.db.deleteTeam(teamId);
  state.race_control.removeTeamLogo(team.name);
  state.broadcastState();
  res.json({ status: "ok", message: `Tim '${team.name}' berhasil dihapus` });
}
