import type { Request, Response } from "express";
import { getClientIp } from "../auth/middleware.js";
import { nowTimestamp } from "../core/raceControl.js";
import { RaceState } from "../models/race.js";
import { getState } from "../state.js";
import { bodyRecord, parseBoolField } from "./parse.js";

export function setFlag(req: Request, res: Response): void {
  const state = getState();
  const body = bodyRecord(req);
  const flag = typeof body.flag === "string" ? body.flag.trim() : "";
  const val = parseBoolField(body.value) ?? String(body.value ?? "") === "true";

  if (!flag) {
    res.status(422).json({ detail: "flag and value are required" });
    return;
  }

  const ip = getClientIp(req);
  const race = state.race_control;

  switch (flag) {
    case "red_flag":
      race.flags.red_flag = val;
      if (val) {
        race.flag_manager.clearYellowFlags();
        race.flags.formation_lap = false;
        race.flags.safety_car = false;
        race.flags.sc_ending = false;
        race.flags.green = false;
        race.safety_car_end_time = 0.0;
        race.green_flag_end_time = 0.0;
        race.log(`FLAG: RED FLAG (from ${ip})`);
      }
      break;

    case "formation_lap":
      race.flags.formation_lap = val;
      if (val) {
        race.flags.red_flag = false;
        race.flags.green = false;
        race.green_flag_end_time = 0.0;
        race.log(`FLAG: FORMATION LAP (from ${ip})`);
      }
      break;

    case "sector_1":
    case "sector_2":
    case "sector_3": {
      const secNum = Number(flag.slice(-1));
      if (val) {
        race.flag_manager.applyManualYellow(secNum, nowTimestamp());
        race.log(`FLAG: YELLOW SECTOR ${secNum} (from ${ip})`);
      } else {
        race.flag_manager.clearManualYellow(secNum);
        race.flags.yellow_flag = race.flags.sector_1 || race.flags.sector_2 || race.flags.sector_3;
        race.log(`FLAG: YELLOW SECTOR ${secNum} OFF (from ${ip})`);
      }
      break;
    }

    case "yellow_flag":
      if (val) {
        race.flags.yellow_flag = true;
        race.flags.red_flag = false;
        race.flags.safety_car = false;
        race.flags.sc_ending = false;
        race.flags.green = false;
        race.green_flag_end_time = 0.0;
        race.log("FLAG: FULL COURSE YELLOW");
      } else {
        race.flag_manager.clearYellowFlags();
        race.log("FLAG: YELLOW FLAG OFF");
      }
      break;

    case "safety_car":
      race.flags.safety_car = val;
      if (val) {
        race.flag_manager.clearYellowFlags();
        race.flags.red_flag = false;
        race.flags.formation_lap = false;
        race.flags.sc_ending = false;
        race.flags.green = false;
        race.green_flag_end_time = 0.0;
        race.log("FLAG: SAFETY CAR DEPLOYED");
      } else {
        race.safety_car_end_time = 0.0;
      }
      break;

    case "sc_ending":
      race.flags.sc_ending = val;
      if (val) {
        race.flags.safety_car = false;
        race.safety_car_end_time = 0.0;
        race.log("FLAG: SC ENDING IN THIS LAP");
      }
      break;

    case "green_flag":
      if (val) {
        race.flag_manager.clearYellowFlags();
        race.flags.red_flag = false;
        race.flags.formation_lap = false;
        race.flags.sc_ending = false;
        race.flags.safety_car = false;
        race.safety_car_end_time = 0.0;
        race.flags.green = true;
        race.sequence_start_time = 0.0;
        if (race.race_state === RaceState.PRE_RACE) {
          race.race_state = RaceState.RACING;
        }
        race.onGreenFlagStart();
        race.log("FLAG: GREEN FLAG ON");
      } else {
        race.flags.green = false;
        race.green_flag_end_time = 0.0;
        race.log("FLAG: GREEN FLAG OFF");
      }
      break;

    case "checkered_flag":
    case "chequered":
      if (val) {
        race.endRace();
        race.log(`FLAG: CHECKERED FLAG (from ${ip})`);
      } else {
        race.flags.checkered_flag = false;
        if (race.race_state === RaceState.FINISHED) {
          race.race_state = RaceState.RACING;
        }
        if (race.is_endurance && race.endurance.phase === "finished") {
          race.endurance.phase = "racing";
        }
        race.log(`FLAG: CHECKERED FLAG OFF (from ${ip})`);
      }
      break;

    default:
      res.status(422).json({ detail: `Unknown flag: ${flag}` });
      return;
  }

  state.broadcastState(true);
  res.json({ status: "Flag updated", flags: { ...race.flags } });
}
