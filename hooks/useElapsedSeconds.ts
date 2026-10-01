"use client";

import { useEffect, useState } from "react";

/** Reports real wall-clock time for an active operation. It intentionally
 * makes no completion estimate because generation has no server progress
 * stream and provider latency varies. */
export function useElapsedSeconds(active: boolean): number {
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  useEffect(() => {
    if (!active) {
      setElapsedSeconds(0);
      return;
    }
    const startedAt = Date.now();
    setElapsedSeconds(0);
    const timer = setInterval(
      () => setElapsedSeconds(Math.floor((Date.now() - startedAt) / 1000)),
      1000
    );
    return () => clearInterval(timer);
  }, [active]);

  return elapsedSeconds;
}
