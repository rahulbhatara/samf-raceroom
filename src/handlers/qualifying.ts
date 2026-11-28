import type { Request, Response } from "express";
import { z } from "zod";
import { QualifyingPhase } from "../core/qualifyingEngine.js";
import { nowTimestamp } from "../core/raceControl.js";
import { getState } from "../state.js";

const QualifyingEventSchema = z.object({
  event: z.string().min(1),
});

const RETURN_TO_PIT_PENALTY_SECONDS = 10;

export function qualifyingEvent(req: Request, res: Response): void {
  const parsed = QualifyingEventSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(422).json({ detail: parsed.error.issues });
    return;
  }

  const { event } = parsed.data;
  const state = getState();
  const rc = state.race_control;

  if (event === "qualifying_session_ended") {
    rc.log("QUALIFYING SESSION ENDED — RETURN TO PIT");
    rc.flags.checkered_flag = true;
    rc.qualifying.activate();
    if (rc.qualifying.phase === QualifyingPhase.SESSION) {
      rc.qualifying.phase = QualifyingPhase.RETURN_TO_PIT;
      rc.qualifying.display_time = rc.qualifying.RETURN_PIT_SECS;
    }
    state.broadcastState();
    res.json({ status: "qualifying_session_ended" });
    return;
  }

  if (event === "return_to_pit_expired") {
    rc.log("RETURN TO PIT EXPIRED — checking drivers not in pit");
    rc.qualifying.phase = QualifyingPhase.ENDED;
    rc.qualifying.display_time = 0.0;

    const now = nowTimestamp();
    for (const [driverId, driver] of rc.drivers.entries()) {
      const inPit = rc.isDriverSafelyInPit(driverId);
      if (!inPit) {
        rc.penalty_manager.applyPenalty(
          driver,
          "Failed to Return to Pit",
          RETURN_TO_PIT_PENALTY_SECONDS,
          now,
        );
        rc.log(`PENALTY: #${driver.number} ${driver.name} — Not in pit after qualifying`);
      } else {
        rc.log(`OK: #${driver.number} ${driver.name} — In pit ✓`);
      }
    }

    state.broadcastState();
    res.json({ status: "return_to_pit_expired", penalties_applied: true });
    return;
  }

  res.json({ status: "unknown_event" });
}
