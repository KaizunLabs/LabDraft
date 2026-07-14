"use client";

import { useBranding } from "@/components/BrandingContext";
import { buildSinglePracticalPdf } from "@/lib/labManualPdf";
import type { PracticalLanguage, PracticalResult } from "@/lib/ai-types";
import { sanitizeFilePart } from "@/lib/utils";

type Props = {
  subject: string;
  practicalNumber: number;
  result: PracticalResult;
  language?: PracticalLanguage;
  className?: string;
};

export default function DownloadPdfButton({
  subject,
  practicalNumber,
  result,
  language = "Python",
  className = ""
}: Props) {
  const { branding } = useBranding();
  const filename = `LabDraft_${sanitizeFilePart(subject)}_Practical_${practicalNumber}.pdf`;

  return (
    <button
      type="button"
      onClick={() => {
        const doc = buildSinglePracticalPdf(subject, practicalNumber, result, language, branding);
        doc.save(filename);
      }}
      className={`btn-ld-primary w-full sm:w-auto ${className}`.trim()}
    >
      Download as PDF
    </button>
  );
}
