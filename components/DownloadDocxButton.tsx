"use client";

import { useState } from "react";
import { useBranding } from "@/components/BrandingContext";
import {
  buildCombinedLabManualDocx,
  buildSinglePracticalDocx,
  downloadDocx
} from "@/lib/labManualDocx";
import type { PracticalLanguage, PracticalResult } from "@/lib/ai-types";
import { sanitizeFilePart } from "@/lib/utils";

type SingleProps = {
  variant: "single";
  subject: string;
  practicalNumber: number;
  result: PracticalResult;
  language?: PracticalLanguage;
  className?: string;
};

type CombinedProps = {
  variant: "combined";
  subject: string;
  language: PracticalLanguage;
  items: { practicalNumber: number; result: PracticalResult }[];
  className?: string;
};

type Props = SingleProps | CombinedProps;

export default function DownloadDocxButton(props: Props) {
  const [busy, setBusy] = useState(false);
  const { branding } = useBranding();

  async function handleClick() {
    setBusy(true);
    try {
      if (props.variant === "single") {
        const doc = buildSinglePracticalDocx(
          props.subject,
          props.practicalNumber,
          props.result,
          props.language ?? "Python",
          branding
        );
        await downloadDocx(
          doc,
          `LabDraft_${sanitizeFilePart(props.subject)}_Practical_${props.practicalNumber}.docx`
        );
      } else {
        const doc = buildCombinedLabManualDocx(props.subject, props.language, props.items, branding);
        await downloadDocx(
          doc,
          `LabDraft_${sanitizeFilePart(props.subject)}_Complete_Manual.docx`
        );
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={busy}
      className={`btn-ld-ghost w-full sm:w-auto ${props.className ?? ""}`.trim()}
    >
      {busy
        ? "Preparing DOCX..."
        : props.variant === "single"
          ? "Download as Word (DOCX)"
          : "Download Complete Manual as Word (DOCX)"}
    </button>
  );
}
