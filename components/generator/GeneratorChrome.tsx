"use client";

import type { PracticalStep } from "@/components/ui/stage-map";
import StageBar from "@/components/ui/StageBar";
import type { PracticalLabType } from "@/lib/lab-types";

export type GeneratorMode = "single" | "multiple";

/**
 * The persistent chrome above the generator: stage bar, lab-type tabs, and the
 * SINGLE / BULK switch.
 *
 * The reference's note on the lab switch is "two words and a rule — no pill
 * track", which is why these are underlined text buttons rather than the
 * LabTypeSelector pill row. Keeping them visible means switching lab type is
 * one click from inside the flow instead of a trip back through the
 * full-screen gate.
 *
 * Deliberately presentational: it owns no state and performs no transitions.
 * Every callback maps onto a state setter the page already had, so the
 * existing flow (gate -> welcome -> method picker -> form) is unchanged and
 * this only adds new entry points into it.
 *
 * Mobile: the tab row and the mode switch wrap onto separate lines rather than
 * shrinking, and the stage bar's four columns stay equal — its labels truncate
 * instead of wrapping, so the bar keeps one line at any width.
 */
export default function GeneratorChrome({
  step,
  labType,
  onLabTypeChange,
  mode,
  onModeChange
}: {
  step: PracticalStep;
  labType: PracticalLabType;
  onLabTypeChange: (next: PracticalLabType) => void;
  mode: GeneratorMode;
  onModeChange: (next: GeneratorMode) => void;
}) {
  const tab = (active: boolean) =>
    `border-b-2 pb-1 text-ld13 transition-colors ${
      active
        ? "border-ld-accent text-ld-text"
        : "border-transparent text-ld-text2 hover:text-ld-text"
    }`;

  const modeBtn = (active: boolean) =>
    `rounded-ldXs px-2.5 py-1 font-mono text-ld10 uppercase tracking-ldEyebrow transition-colors ${
      active ? "bg-ld-accent text-ld-onAccent" : "text-ld-rdFaint hover:text-ld-text"
    }`;

  return (
    <div className="mb-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-x-8 gap-y-4">
        <div
          role="tablist"
          aria-label="Lab type"
          className="flex min-w-0 flex-wrap items-center gap-x-6 gap-y-2"
        >
          <button
            type="button"
            role="tab"
            aria-selected={labType === "programming"}
            onClick={() => onLabTypeChange("programming")}
            className={tab(labType === "programming")}
          >
            Engineering Lab Manual
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={labType === "general"}
            onClick={() => onLabTypeChange("general")}
            className={tab(labType === "general")}
          >
            General Practical
          </button>
        </div>

        <div
          role="group"
          aria-label="Number of practicals"
          className="flex shrink-0 items-center gap-1 rounded-ldSm border border-ld-border p-1"
        >
          <button
            type="button"
            aria-pressed={mode === "single"}
            onClick={() => onModeChange("single")}
            className={modeBtn(mode === "single")}
          >
            Single
          </button>
          <button
            type="button"
            aria-pressed={mode === "multiple"}
            onClick={() => onModeChange("multiple")}
            className={modeBtn(mode === "multiple")}
          >
            Bulk
          </button>
        </div>
      </div>

      <StageBar current={step} />
    </div>
  );
}
