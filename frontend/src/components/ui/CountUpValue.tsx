"use client";

import * as React from "react";

/**
 * Animates a real numeric metric from 0 to `value` on load using requestAnimationFrame.
 * Respects `prefers-reduced-motion` and never fabricates values.
 */
export function CountUpValue({
  value,
  durationMs = 520,
}: {
  value: number;
  durationMs?: number;
}) {
  const [displayValue, setDisplayValue] = React.useState<number>(value);

  React.useEffect(() => {
    if (typeof window === "undefined") return;

    const prefersReduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    if (prefersReduced || value <= 0) {
      return;
    }

    let frameId = 0;
    const startTime = performance.now();

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / durationMs, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayValue(Math.round(value * eased));

      if (progress < 1) {
        frameId = window.requestAnimationFrame(tick);
      }
    };

    frameId = window.requestAnimationFrame(tick);
    return () => {
      if (frameId) window.cancelAnimationFrame(frameId);
    };
  }, [value, durationMs]);

  return <>{displayValue}</>;
}

