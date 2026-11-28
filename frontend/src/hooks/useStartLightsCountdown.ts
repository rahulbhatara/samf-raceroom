import { useState, useEffect, useRef } from "react";

/**
 * Shared hook that computes active F1 start light count (0 to 5)
 * based on a sequenceStartTime timestamp.
 * Uses requestAnimationFrame for jitter-free 60 FPS countdown synchronization.
 */
export function useStartLightsCountdown(active: boolean, sequenceStartTime = 0): number {
  const [activeCount, setActiveCount] = useState<number>(0);
  const localAnchorRef = useRef<number>(0);

  useEffect(() => {
    if (!active) {
      setActiveCount(0);
      localAnchorRef.current = 0;
      return;
    }

    const now = Date.now();
    // Normalize timestamp: if sent in seconds from backend (e.g. Unix ~1.7e9), convert to ms
    const normStart =
      sequenceStartTime > 1e8 && sequenceStartTime < 1e11 && now > 1e11
        ? sequenceStartTime * 1000
        : sequenceStartTime;

    const diffSec = normStart > 0 ? (now - normStart) / 1000 : 0;
    // If start time is reasonable (0s to 6s in past), sync to it; otherwise anchor to local now
    if (normStart > 0 && diffSec >= 0 && diffSec < 6.0) {
      localAnchorRef.current = normStart;
    } else {
      localAnchorRef.current = now;
    }

    let frameId: number;

    const tick = () => {
      const currentNow = Date.now();
      const elapsed = Math.max(0, (currentNow - localAnchorRef.current) / 1000);
      let count = 0;
      if (elapsed >= 4.0) count = 5;
      else if (elapsed >= 3.0) count = 4;
      else if (elapsed >= 2.0) count = 3;
      else if (elapsed >= 1.0) count = 2;
      else if (elapsed >= 0.0) count = 1;

      setActiveCount((prev) => (prev !== count ? count : prev));

      // Stop animation loop once all 5 lights are on
      if (count < 5) {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      cancelAnimationFrame(frameId);
    };
  }, [active, sequenceStartTime]);

  return activeCount;
}
