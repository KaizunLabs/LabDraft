"use client";

import FluidTabs from "@/components/FluidTabs";
import type { PracticalLabType } from "@/lib/lab-types";

const LAB_TYPE_OPTIONS = [
  { value: "programming", label: "Engineering Lab Manual" },
  { value: "general", label: "General Practical Lab" }
] as const;

/**
 * Lab Type switcher shown at the top of the single-practical generator:
 * Engineering Lab Manual (the pre-existing generator, untouched — its value is
 * still "programming") vs General Practical Lab. Fluid segmented control shared
 * with every other mode switcher in the app.
 */
export default function LabTypeSelector({
  value,
  onChange
}: {
  value: PracticalLabType;
  onChange: (next: PracticalLabType) => void;
}) {
  return (
    <div className="relative z-[1] w-full">
      <span className="mb-2 block font-mono text-ld10 uppercase tracking-ldEyebrow text-ld-rdLabel">
        Lab type
      </span>
      <FluidTabs value={value} onChange={onChange} options={LAB_TYPE_OPTIONS} ariaLabel="Lab type" />
    </div>
  );
}
