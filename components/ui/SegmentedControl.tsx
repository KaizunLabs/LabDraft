"use client";

import { useId } from "react";

export type SegmentedOption<T extends string> = {
  value: T;
  label: string;
};

export default function SegmentedControl<T extends string>({
  value,
  onChange,
  options,
  ariaLabel,
  className = ""
}: {
  value: T;
  onChange: (next: T) => void;
  options: readonly SegmentedOption<T>[];
  ariaLabel: string;
  className?: string;
}) {
  const reactId = useId();

  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={`inline-flex items-center gap-0.5 rounded-lg border border-ld-border bg-ld-surface p-0.5 shadow-sm ${className}`.trim()}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        const buttonId = `seg-${reactId}-${opt.value}`;
        return (
          <button
            key={opt.value}
            id={buttonId}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(opt.value)}
            className={`relative rounded-md px-2.5 py-1 text-xs font-medium transition-all duration-150 select-none ${
              active
                ? "bg-ld-bg text-ld-text shadow-[0_1px_2px_rgba(0,0,0,0.12)]"
                : "text-ld-text2 hover:text-ld-text hover:bg-white/[0.04]"
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
