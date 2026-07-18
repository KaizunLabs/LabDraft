"use client";

import { IconInput } from "@/components/PracticalIcons";

type Props = {
  enabled: boolean;
  onToggle: (next: boolean) => void;
  value: string;
  onChange: (next: string) => void;
  idPrefix?: string;
};

/**
 * "Show Program Inputs" — an optional multiline field for sample runtime
 * input values (e.g. what a program's input()/Scanner calls would read).
 * Off by default; when enabled, the AI is asked to use these values to
 * produce a realistic expected output (see app/api/generate/route.ts).
 * Mirrors ExecutionPathField's toggle+field pattern.
 */
export default function ProgramInputsField({
  enabled,
  onToggle,
  value,
  onChange,
  idPrefix = "program-inputs"
}: Props) {
  const id = `${idPrefix}-toggle`;

  return (
    <div>
      <label
        htmlFor={id}
        className={`inline-flex cursor-pointer select-none items-center gap-2 rounded-lg border px-3 py-2 text-sm transition-colors ${
          enabled
            ? "border-ld-accent bg-ld-accent/10 text-ld-text"
            : "border-ld-border bg-ld-surface text-ld-text2 hover:border-ld-borderFocus"
        }`}
      >
        <input
          id={id}
          type="checkbox"
          checked={enabled}
          onChange={(e) => onToggle(e.target.checked)}
          className="h-4 w-4 accent-ld-accent"
        />
        Show Program Inputs
      </label>

      {enabled ? (
        <label className="mt-3 block">
          <span className="tag-label mb-2 flex items-center gap-2 !normal-case">
            <IconInput className="text-ld-accent" />
            Program inputs
          </span>
          <textarea
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={`If the code reads input during execution, enter sample values here,\none per line.\nExample:\n10\n25\nHello World`}
            spellCheck={false}
            rows={5}
            className="input-ld min-h-[120px] resize-y font-mono text-sm"
          />
          <p className="mt-2 text-xs leading-relaxed text-ld-text2">
            Used to generate a realistic sample output — values are read in order.
          </p>
        </label>
      ) : null}
    </div>
  );
}
