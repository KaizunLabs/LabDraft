"use client";

import type { ReactNode } from "react";

/**
 * The pill row used for section selectors (Aim / Theory / Algorithm / Code /
 * Output / Conclusion) and any other multi-select of short labels.
 *
 * Presentation only — it holds no state and owns no domain knowledge. Callers
 * pass the options and the selected set, which is what lets SectionPicker keep
 * its existing "aim is always on" rule and its select-all/aim-only shortcuts
 * without this component knowing anything about practicals.
 *
 * Rendered as a real checkbox group: each pill is an <input type="checkbox">
 * with a styled <label>, inside a <fieldset> with a <legend>. A row of <button>
 * elements would look identical and be unusable with a screen reader, which is
 * how the previous ad-hoc versions were built.
 *
 * A `locked` option renders as selected and non-interactive (aim), with the
 * reason exposed via title rather than being silently unclickable.
 */
export type PillOption<T extends string> = {
  value: T;
  label: string;
  /** Always-on options: shown selected, not toggleable. */
  locked?: boolean;
  lockedReason?: string;
};

export default function PillToggleGroup<T extends string>({
  legend,
  options,
  selected,
  onChange,
  idPrefix,
  disabled = false,
  aside
}: {
  legend: string;
  options: readonly PillOption<T>[];
  selected: readonly T[];
  onChange: (next: T[]) => void;
  idPrefix: string;
  disabled?: boolean;
  /** Right-aligned controls on the legend row — e.g. select-all shortcuts. */
  aside?: ReactNode;
}) {
  const selectedSet = new Set(selected);

  function toggle(value: T) {
    const next = new Set(selectedSet);
    if (next.has(value)) next.delete(value);
    else next.add(value);
    // Preserve the caller's canonical option order rather than click order.
    onChange(options.filter((o) => !o.locked && next.has(o.value)).map((o) => o.value));
  }

  return (
    <fieldset className="min-w-0 border-0 p-0" disabled={disabled}>
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <legend className="float-left font-mono text-ld10 uppercase tracking-ldEyebrow text-ld-rdLabel">
          {legend}
        </legend>
        {aside}
      </div>

      <div className="flex flex-wrap gap-2">
        {options.map((option) => {
          const id = `${idPrefix}-${option.value}`;
          const isOn = option.locked || selectedSet.has(option.value);
          return (
            <div key={option.value} className="contents">
              <input
                type="checkbox"
                id={id}
                checked={isOn}
                disabled={option.locked || disabled}
                onChange={() => toggle(option.value)}
                className="peer sr-only"
              />
              <label
                htmlFor={id}
                title={option.locked ? option.lockedReason : undefined}
                className={`cursor-pointer select-none rounded-ldPill border px-3 py-1.5 text-ld12 transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-ld-accent peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-ld-bg ${
                  isOn
                    ? "border-ld-accent bg-ld-accent/10 text-ld-text"
                    : "border-ld-border text-ld-text2 hover:border-ld-borderFocus hover:text-ld-text"
                } ${option.locked || disabled ? "cursor-not-allowed opacity-70" : ""}`}
              >
                {option.label}
              </label>
            </div>
          );
        })}
      </div>
    </fieldset>
  );
}
