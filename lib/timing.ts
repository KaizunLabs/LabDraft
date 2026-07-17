/**
 * Lightweight per-request stage timing for diagnosing where a request's
 * execution budget actually goes (preflight vs. the AI call vs. parsing).
 * Off by default in production so there's no per-request overhead beyond
 * a no-op closure; enable with DEBUG_TIMING=1 to instrument a live deploy.
 */

const ENABLED = process.env.NODE_ENV !== "production" || process.env.DEBUG_TIMING === "1";

export type Timer = {
  /** Records that `stage` just completed. Safe to call more than once with
   *  the same name (e.g. once per retry attempt). */
  mark: (stage: string) => void;
  /** Logs one summary line: each stage's own duration, then the total. */
  done: (route: string) => void;
};

const noopTimer: Timer = { mark: () => {}, done: () => {} };

export function startTimer(): Timer {
  if (!ENABLED) return noopTimer;

  const start = performance.now();
  const marks: [stage: string, elapsed: number][] = [];

  return {
    mark(stage) {
      marks.push([stage, performance.now() - start]);
    },
    done(route) {
      const total = performance.now() - start;
      let prev = 0;
      const parts = marks.map(([stage, elapsed]) => {
        const dur = elapsed - prev;
        prev = elapsed;
        return `${stage}=${dur.toFixed(0)}ms`;
      });
      console.log(`[LabDraft timing] ${route} ${parts.join(" ")} total=${total.toFixed(0)}ms`);
    }
  };
}
