import { useEffect, useRef, useState } from "react";

export interface SmoothedTelemetry {
  speed: number;       // display speed (km/h or mph)
  speedMps: number;    // raw m/s
  rpm: number;         // 0.0 - 1.0 (normalized)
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
 * Decouples network arrival rate (10-20 Hz) from OBS rendering (60-120 FPS).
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

      // Smooth LERP toward targets
      const speedLerpFactor = 1 - Math.exp(-14 * dt); // fast, responsive
      const rpmLerpFactor = 1 - Math.exp(-18 * dt);   // ultra snappy tachometer

      s.currentSpeedMps += (target.speedMps - s.currentSpeedMps) * speedLerpFactor;
      s.currentRpm += (Math.max(0, Math.min(1, target.rpm)) - s.currentRpm) * rpmLerpFactor;

      // Unit conversion (locked to MPH for visual cockpit HUD)
      const displaySpeed = Math.round(s.currentSpeedMps * 2.23694);

      // Gear formatting
      const gearDisplay =
        target.gear === 0 ? "N" : target.gear === -1 ? "R" : String(target.gear || "N");

      const newSpeed = Math.max(0, displaySpeed);
      const newGear = gearDisplay;
      const cleanRpm = Math.max(0, Math.min(1, s.currentRpm));

      // Throttle React Fiber updates: max 25-30 Hz or upon meaningful visual difference
      const timeSinceLastUpdate = now - s.lastStateUpdateTime;
      const shouldUpdate =
        timeSinceLastUpdate >= 35 ||
        newGear !== s.lastReportedGear ||
        newSpeed !== s.lastReportedSpeed ||
        Math.abs(cleanRpm - s.lastReportedRpm) >= 0.015;

      if (shouldUpdate) {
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
