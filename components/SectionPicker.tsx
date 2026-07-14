"use client";

import { OPTIONAL_SECTIONS, SECTION_LABELS, type PracticalSection } from "@/lib/ai-types";

type Props = {
  /** Currently selected optional sections (excludes the always-on "aim"). */
  selected: PracticalSection[];
  onChange: (next: PracticalSection[]) => void;
  idPrefix?: string;
};

/**
 * Checkbox group letting the user choose which sections to generate. "Aim" is
 * always included (it is the practical's heading) and shown as a locked chip.
 */
export default function SectionPicker({ selected, onChange, idPrefix = "section" }: Props) {
  const selectedSet = new Set(selected);

  function toggle(section: PracticalSection) {
    const next = new Set(selectedSet);
    if (next.has(section)) next.delete(section);
    else next.add(section);
    onChange(OPTIONAL_SECTIONS.filter((s) => next.has(s)));
  }

  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-3">
        <div className="text-sm font-medium text-ld-text2">Sections to generate</div>
        <div className="flex gap-3 text-xs font-medium text-ld-text2">
          <button
            type="button"
            className="transition-colors hover:text-ld-text"
            onClick={() => onChange([...OPTIONAL_SECTIONS])}
          >
            Select all
          </button>
          <button
            type="button"
            className="transition-colors hover:text-ld-text"
            onClick={() => onChange([])}
          >
            Aim only
          </button>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-lg border border-ld-border bg-ld-elevated px-3 py-2 text-sm text-ld-text2">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden>
            <path
              d="M6 10V8a6 6 0 1 1 12 0v2m-9 0h6a3 3 0 0 1 3 3v4a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3v-4a3 3 0 0 1 3-3Z"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          Aim
          <span className="sr-only"> (always included)</span>
        </span>
        {OPTIONAL_SECTIONS.map((section) => {
          const isOn = selectedSet.has(section);
          const id = `${idPrefix}-${section}`;
          return (
            <label
              key={section}
              htmlFor={id}
              className={`inline-flex cursor-pointer select-none items-center gap-2 rounded-lg border px-3 py-2 text-sm transition-colors ${
                isOn
                  ? "border-ld-accent bg-ld-accent/10 text-ld-text"
                  : "border-ld-border bg-ld-surface text-ld-text2 hover:border-ld-borderFocus"
              }`}
            >
              <input
                id={id}
                type="checkbox"
                checked={isOn}
                onChange={() => toggle(section)}
                className="h-4 w-4 accent-ld-accent"
              />
              {SECTION_LABELS[section]}
            </label>
          );
        })}
      </div>
    </div>
  );
}
