import { useEffect, useRef, useState } from "react";

export interface SmoothedTelemetry {
  speed: number;
  speedMps: number;
  rpm: number;
  gear: number | string;
}

export interface RawTelemetryInput {
  speedMps: number;
  rpm: number;
  gear: number;
  speedUnit?: "km/h" | "mph";
}

/**
 * 60 FPS LERP Hook for broadcast telemetry.
 * Smooths speed & RPM between network frames while avoiding React updates when values have settled.
 */
export function useTelemetryLerp(raw: RawTelemetryInput): SmoothedTelemetry {
  const [smoothed, setSmoothed] = useState<SmoothedTelemetry>({
    speed: 0,
    speedMps: 0,
    rpm: 0,
    gear: "N",
  });

  const stateRef = useRef({
    currentSpeedMps: 0,
    currentRpm: 0,
    lastStateUpdateTime: 0,
    lastReportedSpeed: -1,
    lastReportedGear: "",
    lastReportedRpm: -1,
  });

  const targetRef = useRef(raw);
  useEffect(() => {
    targetRef.current = raw;
  }, [raw]);

  useEffect(() => {
    let animId: number;
    let lastFrameTime = performance.now();

    const loop = (now: number) => {
      const dt = Math.max(0.001, Math.min(0.1, (now - lastFrameTime) / 1000));
      lastFrameTime = now;

      const target = targetRef.current;
      const s = stateRef.current;

      const targetRpm = Math.max(0, Math.min(1, target.rpm));
      s.currentSpeedMps += (target.speedMps - s.currentSpeedMps) * (1 - Math.exp(-14 * dt));
      s.currentRpm += (targetRpm - s.currentRpm) * (1 - Math.exp(-18 * dt));

      const mult = target.speedUnit === "km/h" ? 3.6 : 2.23694;
      const newSpeed = Math.max(0, Math.round(s.currentSpeedMps * mult));
      const newGear =
        target.gear === 0 ? "N" : target.gear === -1 ? "R" : String(target.gear || "N");
      const cleanRpm = Math.max(0, Math.min(1, s.currentRpm));

      const gearChanged = newGear !== s.lastReportedGear;
      const valueChanged =
        gearChanged ||
        newSpeed !== s.lastReportedSpeed ||
        Math.abs(cleanRpm - s.lastReportedRpm) >= 0.015;

      const timeSinceLastUpdate = now - s.lastStateUpdateTime;
      if (valueChanged && (gearChanged || timeSinceLastUpdate >= 35)) {
        s.lastStateUpdateTime = now;
        s.lastReportedSpeed = newSpeed;
        s.lastReportedGear = newGear;
        s.lastReportedRpm = cleanRpm;

        setSmoothed({
          speed: newSpeed,
          speedMps: s.currentSpeedMps,
          rpm: cleanRpm,
          gear: newGear,
        });
      }

      animId = requestAnimationFrame(loop);
    };

    animId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animId);
  }, []);

  return smoothed;
}
