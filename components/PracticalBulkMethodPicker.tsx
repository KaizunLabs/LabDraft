"use client";

import ChoiceCard from "@/components/ChoiceCard";
import { IconClipboard, IconPlus, IconUpload } from "@/components/PracticalIcons";
import Eyebrow from "@/components/ui/Eyebrow";
import StageBar from "@/components/ui/StageBar";
import { Button } from "@/components/ui/Button";
import type { BulkInputMethod } from "@/hooks/useBulkPracticalGeneration";

/**
 * Bulk step 1: how the aims get in.
 *
 * Rendered in place rather than behind `.modal-backdrop-ld`, for the same
 * reason as the welcome step — that scrim never actually overlaid anything
 * (its `position: fixed` was overridden by the Tailwind `relative` utility on
 * the sibling screen, and here it covered the shell chrome), and combined with
 * its entry animations it read as a loading screen.
 */
export default function PracticalBulkMethodPicker({
  onBack,
  onChooseMethod
}: {
  onBack: () => void;
  onChooseMethod: (method: Exclude<BulkInputMethod, null>) => void;
}) {
  return (
    <div className="relative z-[1] mx-auto w-full max-w-4xl px-6 py-12 md:py-16">
      <StageBar current="details" className="mb-10" />

      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div className="min-w-0">
          <Eyebrow>Multiple practicals</Eyebrow>
          <h2 className="mt-3 font-display text-ldTitle font-bold text-ld-text">
            How do you want to input your aims?
          </h2>
          <p className="mt-3 max-w-lg text-ld13 leading-relaxed text-ld-text2">
            Pick one method. The details you set next apply to every practical in this batch.
          </p>
        </div>
        <Button variant="secondary" onClick={onBack} className="shrink-0">
          ← Back
        </Button>
      </div>

      <div className="mt-9 grid gap-4 sm:grid-cols-3">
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
  );
}
