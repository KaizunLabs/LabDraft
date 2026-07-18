"use client";

import { Fragment, useRef, useState } from "react";
import { useBranding } from "@/components/BrandingContext";
import { buildGeneralPracticalDocx, downloadDocx } from "@/lib/labManualDocx";
import type { GeneralPracticalResult } from "@/lib/general-practical";
import { sanitizeFilePart } from "@/lib/utils";

type Props = {
  subject: string;
  practicalNumber: number;
  /** The practical/experiment title — used for the document heading. */
  title: string;
  result: GeneralPracticalResult;
  className?: string;
};

/** General Practical counterpart of DownloadDocxButton (single variant). */
export default function DownloadGeneralDocxButton({
  subject,
  practicalNumber,
  title,
  result,
  className = ""
}: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { branding } = useBranding();

  // See DownloadPdfButton.tsx: `busy` state alone doesn't close the
  // re-entrancy window between a click and React's next commit; a ref does.
  const inFlightRef = useRef(false);

  async function handleClick() {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setBusy(true);
    setError(null);
    try {
      const doc = buildGeneralPracticalDocx(subject, practicalNumber, title, result, branding);
      await downloadDocx(
        doc,
        `LabDraft_${sanitizeFilePart(subject)}_Practical_${practicalNumber}.docx`
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not generate the DOCX. Please try again.");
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
        className={`btn-ld-ghost w-full sm:w-auto ${className}`.trim()}
      >
        {busy ? "Preparing DOCX..." : "Download as Word (DOCX)"}
      </button>
      {error ? <p className="mt-2 text-sm text-ld-accent">{error}</p> : null}
    </Fragment>
  );
}
