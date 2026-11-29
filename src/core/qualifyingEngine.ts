import { config } from "./config.js";

export enum QualifyingPhase {
  SESSION = "session",
  RETURN_TO_PIT = "return_to_pit",
  ENDED = "ended",
}

export interface QualifyingTimerResult {
  display_time: number;
  phase: QualifyingPhase;
  transition: "session_ended" | "return_pit_expired" | null;
}

export class QualifyingEngine {
  readonly BUFFER_SECONDS = config.CEF_TIMER_BUFFER_SECS;
  readonly RETURN_PIT_SECS = config.QUALIFYING_RETURN_PIT_SECS;

  phase: QualifyingPhase = QualifyingPhase.SESSION;
  return_pit_start_time = 0.0;
  display_time = 0.0;
  active = false;
  private hasStarted = false;

  activate(): void {
    if (!this.active) {
      this.active = true;
      this.phase = QualifyingPhase.SESSION;
      this.return_pit_start_time = 0.0;
      this.display_time = 0.0;
      this.hasStarted = false;
    }
  }

  processTimer(cefSeconds: number): QualifyingTimerResult {
    if (!this.active) {
      return { display_time: 0.0, phase: QualifyingPhase.SESSION, transition: null };
    }

    if (this.phase === QualifyingPhase.SESSION) {
      const displayTime = Math.max(0.0, cefSeconds - this.BUFFER_SECONDS);
      this.display_time = displayTime;
      if (displayTime > 0) {
        this.hasStarted = true;
      }

      if (displayTime <= 0 && (cefSeconds > 0 || this.hasStarted)) {
        this.phase = QualifyingPhase.RETURN_TO_PIT;
        this.return_pit_start_time = cefSeconds;
        this.display_time = this.RETURN_PIT_SECS;
        return {
          display_time: this.RETURN_PIT_SECS,
          phase: QualifyingPhase.RETURN_TO_PIT,
          transition: "session_ended",
        };
      }

      return { display_time: displayTime, phase: QualifyingPhase.SESSION, transition: null };
    }

    if (this.phase === QualifyingPhase.RETURN_TO_PIT) {
      if (this.return_pit_start_time <= 0.0 && cefSeconds > 0.0) {
        this.return_pit_start_time = cefSeconds;
      }
      const elapsed = Math.max(0.0, this.return_pit_start_time - cefSeconds);
      const remaining = Math.max(0.0, this.RETURN_PIT_SECS - elapsed);
      this.display_time = remaining;

      if (remaining <= 0) {
        this.phase = QualifyingPhase.ENDED;
        this.display_time = 0.0;
        return { display_time: 0.0, phase: QualifyingPhase.ENDED, transition: "return_pit_expired" };
      }

      return { display_time: remaining, phase: QualifyingPhase.RETURN_TO_PIT, transition: null };
    }

    this.display_time = 0.0;
    return { display_time: 0.0, phase: QualifyingPhase.ENDED, transition: null };
  }

  reset(): void {
    this.phase = QualifyingPhase.SESSION;
    this.return_pit_start_time = 0.0;
    this.display_time = 0.0;
    this.active = false;
    this.hasStarted = false;
  }
}
