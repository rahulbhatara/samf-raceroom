import { useState, useEffect, useRef } from "react";

/**
 * Computes active F1 start light count (0 to 5) from a sequenceStartTime timestamp.
 * Uses requestAnimationFrame until all 5 lights are illuminated.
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
    const normStart =
      sequenceStartTime > 1e8 && sequenceStartTime < 1e11 && now > 1e11
        ? sequenceStartTime * 1000
        : sequenceStartTime;

    const diffSec = normStart > 0 ? (now - normStart) / 1000 : 0;
    localAnchorRef.current = normStart > 0 && diffSec >= 0 && diffSec < 6.0 ? normStart : now;

    let frameId: number | null = null;

    const tick = () => {
      const elapsed = Math.max(0, (Date.now() - localAnchorRef.current) / 1000);
      const count = Math.min(5, Math.floor(elapsed) + 1);
      setActiveCount((prev) => (prev !== count ? count : prev));

      if (count < 5) {
        frameId = requestAnimationFrame(tick);
      } else {
        frameId = null;
      }
    };

    tick();

    return () => {
      if (frameId !== null) {
        cancelAnimationFrame(frameId);
      }
    };
  }, [active, sequenceStartTime]);

  return activeCount;
}
