"use client";

import ChoiceCard from "@/components/ChoiceCard";
import { BulkMode as IconLayers, SinglePractical as IconDocument } from "@/lib/icons";
import Eyebrow from "@/components/ui/Eyebrow";
import StageBar from "@/components/ui/StageBar";

/**
 * Step 2 of the generator flow: one practical or many.
 *
 * No longer a modal. It used to render `.modal-backdrop-ld` — a full-width
 * dark scrim with a 6px backdrop-blur — over the page, with a pulsing dot on
 * its kicker. Behind three stacked entry animations that all hold opacity 0
 * until they run, the first paint was a dark field with a blinking dot and
 * nothing else, which read as a hung loading screen rather than a question.
 *
 * It is also not a real modal in behaviour: the backdrop computed
 * `position: relative` (the Tailwind `relative` utility outranks the class's
 * `position: fixed`, since utilities layer after components), so it never
 * overlaid anything — the rest of the page simply sat underneath it.
 *
 * So it is now what it always was: a step in the flow, rendered in place, with
 * the same stage bar as every other generator screen.
 */
export default function PracticalWelcomeModal({
  onChooseSingle,
  onChooseMultiple
}: {
  onChooseSingle: () => void;
  onChooseMultiple: () => void;
}) {
  return (
    <div className="relative z-[1] mx-auto w-full max-w-2xl px-6 py-12 md:py-16">
      <StageBar current="count" className="mb-10" />

      <Eyebrow>Lab manual generator</Eyebrow>
      <h2 className="mt-3 font-display text-ldTitle font-bold text-ld-text">
        How many practicals do you want to generate?
      </h2>
      <p className="mt-3 max-w-md text-ld13 leading-relaxed text-ld-text2">
        Choose one path. You can always refresh the page to switch later.
      </p>

      <div className="mt-9 grid gap-4 sm:grid-cols-2">
        <ChoiceCard
          title="Single Practical"
          description="One practical at a time — the full experience you already know."
          icon={<IconDocument size={18} strokeWidth={1.6} aria-hidden />}
          onClick={onChooseSingle}
        />
        <ChoiceCard
          title="Multiple Practicals"
          description="Build a full lab manual in one go and download a single combined PDF."
          icon={<IconLayers size={18} strokeWidth={1.6} aria-hidden />}
          onClick={onChooseMultiple}
        />
      </div>
    </div>
  );
}
