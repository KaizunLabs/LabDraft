"use client";

import { buildCombinedLabManualPdf } from "@/lib/labManualPdf";
import type { PracticalLanguage, PracticalResult } from "@/lib/ai-types";
import { sanitizeFilePart } from "@/lib/utils";

type Props = {
  subject: string;
  language: PracticalLanguage;
  items: { practicalNumber: number; result: PracticalResult }[];
};

export default function DownloadCombinedLabManualButton({ subject, language, items }: Props) {
  const filename = `LabDraft_${sanitizeFilePart(subject)}_Complete_Manual.pdf`;

  return (
    <button
      type="button"
      onClick={() => {
        const doc = buildCombinedLabManualPdf(subject, language, items);
        doc.save(filename);
      }}
      className="btn-ld-primary w-full sm:w-auto"
    >
      Download Complete Lab Manual PDF
    </button>
  );
}
