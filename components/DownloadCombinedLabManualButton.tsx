"use client";

import { useRef, useState } from "react";
import { useBranding } from "@/components/BrandingContext";
import { buildCombinedLabManualPdf } from "@/lib/labManualPdf";
import type { PracticalLanguage, PracticalResult } from "@/lib/ai-types";
import { sanitizeFilePart } from "@/lib/utils";

type Props = {
  subject: string;
  language: PracticalLanguage;
  items: { practicalNumber: number; result: PracticalResult }[];
};

/** Lets one event-loop tick pass before the synchronous jsPDF build blocks
 *  the main thread — a combined manual with many practicals + images takes
 *  long enough that without this the "Generating..." label never renders
 *  and stacked clicks queue up overlapping builds+downloads.
 *  setTimeout, not requestAnimationFrame: rAF never fires on a hidden
 *  document, so backgrounding the tab right after clicking would leave the
 *  button stuck on "Generating..." forever. setTimeout only throttles. */
function yieldToEventLoop(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

export default function DownloadCombinedLabManualButton({ subject, language, items }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { branding } = useBranding();
  const filename = `LabDraft_${sanitizeFilePart(subject)}_Complete_Manual.pdf`;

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
      const doc = buildCombinedLabManualPdf(subject, language, items, branding);
      doc.save(filename);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not generate the PDF. Please try again.");
    } finally {
      inFlightRef.current = false;
      setBusy(false);
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={handleClick}
        disabled={busy}
        className="btn-ld-primary w-full sm:w-auto"
      >
        {busy ? "Generating PDF..." : "Download Complete Lab Manual PDF"}
      </button>
      {error ? <p className="mt-2 text-sm text-ld-accent">{error}</p> : null}
    </div>
  );
}
