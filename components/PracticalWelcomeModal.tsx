"use client";

import ChoiceCard from "@/components/ChoiceCard";
import { BulkMode as IconLayers, SinglePractical as IconDocument } from "@/lib/icons";
import PracticalStepper from "@/components/PracticalStepper";

export default function PracticalWelcomeModal({
  onChooseSingle,
  onChooseMultiple
}: {
  onChooseSingle: () => void;
  onChooseMultiple: () => void;
}) {
  return (
    <div className="modal-backdrop-ld modal-backdrop-ld-welcome relative animate-labdraft-modal-backdrop">
      <div className="modal-panel-ld relative z-10 w-full max-w-xl p-6 animate-labdraft-modal-panel sm:p-10">
        <PracticalStepper current="count" />
        <p className="section-kicker label-pulse-dot text-center">— LAB MANUAL GENERATOR</p>
        <h2 className="mt-2 text-center text-2xl font-bold tracking-tight text-ld-text sm:text-3xl">
          How many practicals do you want to generate?
        </h2>
        <p className="mx-auto mt-3 max-w-md text-center text-sm text-ld-text2">
          Choose one path. You can always refresh the page to switch later.
        </p>
        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          <ChoiceCard
            title="Single Practical"
            description="One practical at a time — the full experience you already know."
            icon={<IconDocument />}
            onClick={onChooseSingle}
          />
          <ChoiceCard
            title="Multiple Practicals"
            description="Build a full lab manual in one go and download a single combined PDF."
            icon={<IconLayers />}
            onClick={onChooseMultiple}
          />
        </div>
      </div>
    </div>
  );
}
