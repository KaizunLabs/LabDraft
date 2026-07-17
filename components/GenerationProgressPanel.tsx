"use client";

import { GENERATION_STAGES } from "@/hooks/useGenerationStages";

type StageState = "pending" | "active" | "done";

function StageMark({ state }: { state: StageState }) {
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
  stageIndex: number;
  /** "success" cascades every reached stage straight to a checkmark (the
   *  "success animation" before Download unlocks); "loading" shows exactly
   *  one active spinner at a time. */
  phase: "loading" | "success";
};

export default function GenerationProgressPanel({ stageIndex, phase }: Props) {
  return (
    <div className="panel-ld p-5" aria-live="polite" aria-busy={phase === "loading"}>
      <ul className="space-y-2.5">
        {GENERATION_STAGES.map((label, i) => {
          const state: StageState =
            i < stageIndex || (phase === "success" && i <= stageIndex)
              ? "done"
              : i === stageIndex
                ? "active"
                : "pending";
          return (
            <li key={label} className="flex items-center gap-3 text-sm transition-colors duration-300">
              <StageMark state={state} />
              <span
                className={
                  state === "pending" ? "text-ld-muted" : state === "active" ? "font-medium text-ld-text" : "text-ld-text"
                }
              >
                {label}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
