"use client";

import type { LabType } from "@/lib/general-practical";

const pillTab = (active: boolean) => `pill-tab${active ? " pill-tab-active" : ""}`;

/**
 * Lab Type switcher shown at the top of the single-practical generator:
 * Programming Lab (the pre-existing generator, untouched) vs General
 * Practical Lab (Phase 2). Same pill-tab visual language as the existing
 * Generation Mode switcher inside the programming form.
 */
export default function LabTypeSelector({
  value,
  onChange
}: {
  value: LabType;
  onChange: (next: LabType) => void;
}) {
  return (
    <div className="relative z-[1] mx-auto max-w-4xl animate-labdraft-fade-up">
      <section className="card-ld card-ld-static hover:!translate-y-0 !p-5">
        <span className="tag-label mb-2 block">Lab Type</span>
        <div className="pill-tab-switcher">
          <button
            type="button"
            onClick={() => onChange("programming")}
            className={pillTab(value === "programming")}
            aria-pressed={value === "programming"}
          >
            Programming Lab
          </button>
          <button
            type="button"
            onClick={() => onChange("general")}
            className={pillTab(value === "general")}
            aria-pressed={value === "general"}
          >
            General Practical Lab
          </button>
        </div>
      </section>
    </div>
  );
}
