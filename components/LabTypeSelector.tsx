"use client";

import FluidTabs from "@/components/FluidTabs";
import type { LabType } from "@/lib/general-practical";

const LAB_TYPE_OPTIONS = [
  { value: "programming", label: "Programming Lab" },
  { value: "general", label: "General Practical Lab" }
] as const;

/**
 * Lab Type switcher shown at the top of the single-practical generator:
 * Programming Lab (the pre-existing generator, untouched) vs General
 * Practical Lab. Fluid segmented control shared with every other mode
 * switcher in the app.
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
        <FluidTabs value={value} onChange={onChange} options={LAB_TYPE_OPTIONS} ariaLabel="Lab type" />
      </section>
    </div>
  );
}
