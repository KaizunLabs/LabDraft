"use client";

import type { GenerationStageView } from "@/lib/generation-stages";

/**
 * The app's single generation-progress surface — Programming Lab, General
 * Practical, Code Studio and the export buttons all render this, so a
 * LabDraft generation looks and reads the same wherever it is started. A new
 * generator only needs a preset in lib/generation-stages.ts.
 *
 * Each stage carries its own bar. Bars are drawn with `transform: scaleX()`
 * on a composited layer rather than an animated `width`, so filling one
 * never triggers layout — the whole panel stays on the compositor while a
 * heavy client-side PDF build runs on the main thread beside it.
 */

function StageMark({ state }: { state: GenerationStageView["state"] }) {
  if (state === "done") {
    return (
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden className="shrink-0 text-ld-accent">
        <circle cx="8" cy="8" r="7" fill="rgb(var(--ld-accent) / 0.14)" />
        <path
          d="M4.5 8.2L6.8 10.5L11.5 5.5"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (state === "active") {
    return <span className="spinner-thin h-4 w-4 shrink-0" aria-hidden />;
  }
  return <span className="h-4 w-4 shrink-0 rounded-full border border-ld-border" aria-hidden />;
}

type Props = {
  stages: GenerationStageView[];
  /** "loading" while the request is in flight; "success" once it resolved. */
  phase: "loading" | "success";
  /** Optional context line, e.g. "Practical 3 of 12". */
  note?: string;
  className?: string;
};

export default function GenerationProgress({ stages, phase, note, className = "" }: Props) {
  const active = stages.find((s) => s.state === "active");
  const done = stages.filter((s) => s.state === "done").length;

  return (
    <div
      className={`panel-ld p-5 ${className}`.trim()}
      role="status"
      aria-live="polite"
      aria-busy={phase === "loading"}
    >
      {/* One concise announcement for assistive tech — reading eight bars on
          every tick would be noise, so the visual list is aria-hidden. */}
      <span className="sr-only">
        {active ? `${active.label} — step ${done + 1} of ${stages.length}` : "Generation complete"}
      </span>

      <ul className="space-y-3" aria-hidden>
        {stages.map((s) => (
          <li key={s.id} className="gen-stage" data-state={s.state}>
            <div className="flex items-center gap-3 text-sm">
              <StageMark state={s.state} />
              <span className="gen-stage-label">{s.label}</span>
            </div>
            <div className="gen-stage-track">
              <span className="gen-stage-fill" style={{ transform: `scaleX(${s.progress})` }} />
            </div>
          </li>
        ))}
      </ul>

      {note ? <p className="mt-4 text-xs text-ld-text2">{note}</p> : null}
    </div>
  );
}
