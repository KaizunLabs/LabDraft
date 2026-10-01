"use client";

import { IconInput } from "@/components/PracticalIcons";
import SegmentedControl from "@/components/ui/SegmentedControl";
import type { ProgramInputMode } from "@/lib/ai-types";

const INPUT_MODE_OPTIONS = [
  { value: "auto", label: "Auto" },
  { value: "interactive", label: "User input" },
  { value: "fixed", label: "Fixed sample" }
] as const;

const MODE_COPY: Record<ProgramInputMode, string> = {
  auto: "Chooses user input for app-like tasks such as calculators and menus; keeps simple algorithm demonstrations self-contained.",
  interactive: "Requires the generated program to read values from the user. Optional sample values are used to verify the output.",
  fixed: "Builds representative values into the program for a deterministic classroom example."
};

type Props = {
  mode: ProgramInputMode;
  onModeChange: (next: ProgramInputMode) => void;
  value: string;
  onChange: (next: string) => void;
  idPrefix?: string;
  compact?: boolean;
};

export default function ProgramInputsField({
  mode,
  onModeChange,
  value,
  onChange,
  idPrefix = "program-inputs",
  compact = false
}: Props) {
  const valuesId = idPrefix + "-values";

  return (
    <div>
      <span className="tag-label mb-2 flex items-center gap-2 !normal-case">
        <IconInput className="text-ld-accent" />
        Program input behavior
      </span>
      <SegmentedControl
        value={mode}
        onChange={onModeChange}
        options={INPUT_MODE_OPTIONS}
        ariaLabel="Program input behavior"
        className="w-full justify-between sm:w-auto"
      />
      <p className="mt-2 text-xs leading-relaxed text-ld-text2">{MODE_COPY[mode]}</p>

      {!compact && mode === "interactive" ? (
        <label className="mt-3 block" htmlFor={valuesId}>
          <span className="tag-label mb-2 block !normal-case">Verification sample (optional)</span>
          <textarea
            id={valuesId}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            placeholder={"Enter values in the order the program reads them.\nExample:\n+\n10\n25\nq"}
            spellCheck={false}
            rows={5}
            className="input-ld min-h-[120px] resize-y font-mono text-sm"
          />
          <p className="mt-2 text-xs leading-relaxed text-ld-text2">
            If left blank, LabDraft creates a private sample only for output verification.
          </p>
        </label>
      ) : null}
    </div>
  );
}
