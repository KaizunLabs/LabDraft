"use client";

import { Fragment, useRef, useState } from "react";
import { useBranding } from "@/components/BrandingContext";
import type { GeneralPracticalResult } from "@/lib/general-practical";
import { sanitizeFilePart } from "@/lib/utils";

type Props = {
  subject: string;
  practicalNumber: number;
  /** The practical/experiment title — used for the heading and index entry. */
  title: string;
  result: GeneralPracticalResult;
  className?: string;
};

/** See DownloadPdfButton.tsx for why this is setTimeout, not rAF. */
function yieldToEventLoop(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

/** General Practical counterpart of DownloadPdfButton — same UX contract
 *  (re-entrancy ref, yield-before-build, dynamic jsPDF import). */
export default function DownloadGeneralPdfButton({
  subject,
  practicalNumber,
  title,
  result,
  className = ""
}: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { branding } = useBranding();
  const filename = `LabDraft_${sanitizeFilePart(subject)}_Practical_${practicalNumber}.pdf`;

  // See DownloadPdfButton.tsx: `busy` state alone doesn't close the
  // re-entrancy window between a click and React's next commit; a ref does.
  const inFlightRef = useRef(false);

  async function handleClick() {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setBusy(true);
    setError(null);
    try {
      await yieldToEventLoop();
      const { buildGeneralPracticalPdf } = await import("@/lib/labManualPdf");
      const doc = buildGeneralPracticalPdf(subject, practicalNumber, title, result, branding);
      doc.save(filename);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not generate the PDF. Please try again.");
    } finally {
      inFlightRef.current = false;
      setBusy(false);
    }
  }

  return (
    <Fragment>
      <button
        type="button"
        onClick={handleClick}
        disabled={busy}
        className={`btn-ld-primary w-full sm:w-auto ${className}`.trim()}
      >
        {busy ? "Generating PDF..." : "Download as PDF"}
      </button>
      {error ? <p className="mt-2 text-sm text-ld-accent">{error}</p> : null}
    </Fragment>
  );
}
