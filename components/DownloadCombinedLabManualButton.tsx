"use client";

import { buildCombinedLabManualPdf } from "@/lib/labManualPdf";
import type { GeminiLanguage, GeminiPracticalResult } from "@/lib/gemini";

type Props = {
  subject: string;
  language: GeminiLanguage;
  items: { practicalNumber: number; result: GeminiPracticalResult }[];
};

function sanitizeFilePart(input: string) {
  return input.replace(/[^a-z0-9]+/gi, "_").replace(/^_+|_+$/g, "");
}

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
