"use client";

import ChoiceCard from "@/components/ChoiceCard";
import { IconClipboard, IconPlus, IconUpload } from "@/components/PracticalIcons";
import PracticalStepper from "@/components/PracticalStepper";
import type { BulkInputMethod } from "@/hooks/useBulkPracticalGeneration";

export default function PracticalBulkMethodPicker({
  onBack,
  onChooseMethod
}: {
  onBack: () => void;
  onChooseMethod: (method: Exclude<BulkInputMethod, null>) => void;
}) {
  return (
    <div className="modal-backdrop-ld animate-labdraft-modal-backdrop">
      <div className="modal-panel-ld w-full max-w-3xl p-6 animate-labdraft-modal-panel sm:p-8">
        <button
          type="button"
          onClick={onBack}
          className="text-sm font-medium text-ld-text2 transition-colors duration-200 hover:text-ld-text"
        >
          ← Back
        </button>
        <div className="mt-4">
          <PracticalStepper current="details" />
        </div>
        <h2 className="text-center text-xl font-bold text-ld-text sm:text-2xl">
          How do you want to input your aims?
        </h2>
        <p className="mt-2 text-center text-sm text-ld-text2">
          Pick one method. The details you set next apply to every practical in this batch.
        </p>
        <div className="mt-8 grid gap-4 sm:grid-cols-3">
          <ChoiceCard
            title="Add One by One"
            description="Add rows with practical number and aim. Add or remove as you go."
            icon={<IconPlus />}
            onClick={() => onChooseMethod("onebyone")}
          />
          <ChoiceCard
            title="Paste All at Once"
            description="Paste text like “Practical 1: …”. AI splits them automatically."
            icon={<IconClipboard />}
            onClick={() => onChooseMethod("paste")}
          />
          <ChoiceCard
            title="Upload a Text File"
            description="Each line in a .txt file is one practical aim, in order."
            icon={<IconUpload />}
            onClick={() => onChooseMethod("upload")}
          />
        </div>
      </div>
    </div>
  );
}
