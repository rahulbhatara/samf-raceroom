import type { Request, Response } from "express";
import { getClientIp } from "../auth/middleware.js";
import { nowTimestamp } from "../core/raceControl.js";
import { getState } from "../state.js";

export function setFlag(req: Request, res: Response): void {
  const state = getState();
  const body = (req.body ?? {}) as Record<string, unknown>;
  const flag = typeof body.flag === "string" ? body.flag : "";
  const value = typeof body.value === "string" ? body.value : String(body.value ?? "");

  if (!flag) {
    res.status(422).json({ detail: "flag and value are required" });
    return;
  }

  const val = value === "true";
  const ip = getClientIp(req);
  const race = state.race_control;

  if (flag === "red_flag") {
    race.flags.red_flag = val;
    if (val) {
      race.flags.yellow_flag = false;
      race.flags.sector_1 = false;
      race.flags.sector_2 = false;
      race.flags.sector_3 = false;
      race.flags.formation_lap = false;
      race.flags.safety_car = false;
      race.log(`FLAG: RED FLAG (from ${ip})`);
    }
  } else if (flag === "formation_lap") {
    race.flags.formation_lap = val;
    if (val) {
      race.flags.red_flag = false;
      race.flags.green = false;
      race.log(`FLAG: FORMATION LAP (from ${ip})`);
    }
  } else if (flag === "sector_1" || flag === "sector_2" || flag === "sector_3") {
    const secNum = Number(flag.split("_")[1]);
    if (val) {
      race.flag_manager.applyManualYellow(secNum, nowTimestamp());
      race.log(`FLAG: YELLOW SECTOR ${secNum} (from ${ip})`);
    } else {
      race.flag_manager.clearManualYellow(secNum);
      race.flags.yellow_flag =
        race.flags.sector_1 || race.flags.sector_2 || race.flags.sector_3;
      race.log(`FLAG: YELLOW SECTOR ${secNum} OFF (from ${ip})`);
    }
  } else if (flag === "yellow_flag") {
    race.flags.yellow_flag = val;
    if (val) {
      race.flags.red_flag = false;
      race.flags.safety_car = false;
      race.flags.sc_ending = false;
      race.log("FLAG: FULL COURSE YELLOW");
    }
  } else if (flag === "safety_car") {
    race.flags.safety_car = val;
    if (val) {
      race.flags.red_flag = false;
      race.flags.yellow_flag = false;
      race.flags.sector_1 = false;
      race.flags.sector_2 = false;
      race.flags.sector_3 = false;
      race.flags.formation_lap = false;
      race.flags.sc_ending = false;
      race.flags.green = false;
      race.log("FLAG: SAFETY CAR DEPLOYED");
    }
  } else if (flag === "sc_ending") {
    race.flags.sc_ending = val;
    if (val) {
      race.flags.safety_car = false;
      race.log("FLAG: SC ENDING IN THIS LAP");
    }
  } else if (flag === "green_flag") {
    if (val) {
      race.flags.sc_ending = false;
      race.flags.safety_car = false;
      race.flags.yellow_flag = false;
      race.flags.sector_1 = false;
      race.flags.sector_2 = false;
      race.flags.sector_3 = false;
      race.flags.green = true;
      race.sequence_start_time = 0.0;
      race.onGreenFlagStart();
      race.log("FLAG: GREEN FLAG ON");
    } else {
      race.flags.green = false;
      race.log("FLAG: GREEN FLAG OFF");
    }
  } else if (flag === "checkered_flag" || flag === "chequered") {
    race.flags.checkered_flag = val;
    if (val) {
      race.endRace();
      race.log(`FLAG: CHECKERED FLAG (from ${ip})`);
    } else {
      race.log(`FLAG: CHECKERED FLAG OFF (from ${ip})`);
    }
  }

  const flagsDict = { ...race.flags };
  state.broadcastState(true);
  res.json({ status: "Flag updated", flags: flagsDict });
}
