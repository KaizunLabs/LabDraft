"use client";

import { buildSinglePracticalPdf } from "@/lib/labManualPdf";
import type { GeminiLanguage, GeminiPracticalResult } from "@/lib/gemini";

type Props = {
  subject: string;
  practicalNumber: number;
  result: GeminiPracticalResult;
  language?: GeminiLanguage;
  className?: string;
};

function sanitizeFilePart(input: string) {
  return input.replace(/[^a-z0-9]+/gi, "_").replace(/^_+|_+$/g, "");
}

export default function DownloadPdfButton({
  subject,
  practicalNumber,
  result,
  language = "Python",
  className = ""
}: Props) {
  const filename = `LabDraft_${sanitizeFilePart(subject)}_Practical_${practicalNumber}.pdf`;

  return (
    <button
      type="button"
      onClick={() => {
        const doc = buildSinglePracticalPdf(subject, practicalNumber, result, language);
        doc.save(filename);
      }}
      className={`btn-ld-primary w-full sm:w-auto ${className}`.trim()}
    >
      Download as PDF
    </button>
  );
}
