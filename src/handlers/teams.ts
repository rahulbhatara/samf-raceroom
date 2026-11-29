import type { Request, Response } from "express";
import { getState } from "../state.js";
import { bodyRecord, parseIntField } from "./parse.js";

const DEFAULT_LOGO_URL =
  "https://cdn.jsdelivr.net/gh/rahulbhatara/samcjgv-tools@main/assets/logo_samc.png";

export function getTeams(_req: Request, res: Response): void {
  const state = getState();
  res.json(
    state.db.getAllTeams().map((t) => {
      const [driversCount, carsCount] = state.db.countDriversAndCarsByTeam(t.name);
      return { ...t, drivers_count: driversCount, cars_count: carsCount };
    }),
  );
}

export function addTeam(req: Request, res: Response): void {
  const state = getState();
  const body = bodyRecord(req);
  const cleanName = typeof body.name === "string" ? body.name.trim() : "";
  const rawColor = typeof body.color === "string" ? body.color.trim() : "#E10600";
  const rawLogoUrl = typeof body.logo_url === "string" ? body.logo_url.trim() : "";

  if (!cleanName) {
    res.status(400).json({ error: "Nama tim tidak boleh kosong" });
    return;
  }
  if (state.db.getTeamByName(cleanName)) {
    res.status(400).json({ error: `Tim '${cleanName}' sudah terdaftar` });
    return;
  }

  const finalLogoUrl = rawLogoUrl || DEFAULT_LOGO_URL;
  const teamId = state.db.createTeam(cleanName, rawColor || "#E10600", finalLogoUrl);

  state.race_control.setTeamLogo(cleanName, finalLogoUrl);
  state.broadcastState();
  res.json({
    status: "ok",
    message: `Tim '${cleanName}' berhasil ditambahkan`,
    team: state.db.getTeamById(teamId),
  });
}

export function updateTeam(req: Request, res: Response): void {
  const state = getState();
  const body = bodyRecord(req);
  const teamId = parseIntField(body.team_id);

  if (teamId === null) {
    res.status(422).json({ detail: "Invalid team_id" });
    return;
  }

  const team = state.db.getTeamById(teamId);
  if (!team) {
    res.status(404).json({ error: `Tim dengan ID ${teamId} tidak ditemukan` });
    return;
  }

  const cleanName = typeof body.name === "string" ? body.name.trim() : "";
  if (!cleanName) {
    res.status(400).json({ error: "Nama tim tidak boleh kosong" });
    return;
  }

  const nameCheck = state.db.getTeamByName(cleanName);
  if (nameCheck && nameCheck.id !== teamId) {
    res.status(400).json({ error: `Nama tim '${cleanName}' sudah digunakan tim lain` });
    return;
  }

  const newLogoUrl = Object.prototype.hasOwnProperty.call(body, "logo_url")
    ? body.logo_url != null
      ? String(body.logo_url).trim()
      : ""
    : team.logo_url;

  const oldTeamName = team.name;
  const cleanColor = (typeof body.color === "string" ? body.color : team.color).trim();

  state.db.updateTeam(teamId, { name: cleanName, color: cleanColor, logo_url: newLogoUrl });

  const nameChanged = oldTeamName.toLowerCase() !== cleanName.toLowerCase();
  const colorChanged = team.color.trim().toLowerCase() !== cleanColor.toLowerCase();

  if (nameChanged || colorChanged) {
    state.db.syncTeamReferences(oldTeamName, cleanName, colorChanged ? cleanColor : undefined);
    if (nameChanged) {
      state.race_control.removeTeamLogo(oldTeamName);
    }

    const oldLower = oldTeamName.trim().toLowerCase();
    for (const d of state.race_control.drivers.values()) {
      const dTeamLower = d.team.trim().toLowerCase();
      if (dTeamLower === oldLower) {
        if (nameChanged) d.team = cleanName;
        if (colorChanged) d.color = cleanColor;
      } else if (dTeamLower.startsWith(`${oldLower} [`)) {
        if (nameChanged) {
          const bracketIdx = d.team.indexOf("[");
          d.team = `${cleanName} ${bracketIdx >= 0 ? d.team.slice(bracketIdx) : ""}`.trim();
        }
        if (colorChanged) d.color = cleanColor;
      }
    }

    for (const car of state.race_control.endurance.cars.values()) {
      if (car.team_name.trim().toLowerCase() === oldLower) {
        if (nameChanged) car.team_name = cleanName;
        if (colorChanged) car.color = cleanColor;
      }
    }
  }

  state.race_control.setTeamLogo(cleanName, newLogoUrl);
  state.broadcastState();
  res.json({ status: "ok", message: `Tim '${cleanName}' berhasil diperbarui` });
}

export function deleteTeam(req: Request, res: Response): void {
  const state = getState();
  const teamId = parseIntField(bodyRecord(req).team_id);

  if (teamId === null || teamId <= 0) {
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
    const details = [
      ...(dCnt > 0 ? [`${dCnt} driver`] : []),
      ...(cCnt > 0 ? [`${cCnt} mobil WEC`] : []),
    ];
    res.status(400).json({
      error: `Tidak dapat menghapus tim '${team.name}'. Terdapat ${details.join(" dan ")} yang sedang terikat ke tim ini. Hapus atau pindahkan driver/mobil tersebut terlebih dahulu.`,
    });
    return;
  }

  state.db.deleteTeam(teamId);
  state.race_control.removeTeamLogo(team.name);
  state.broadcastState();
  res.json({ status: "ok", message: `Tim '${team.name}' berhasil dihapus` });
}
