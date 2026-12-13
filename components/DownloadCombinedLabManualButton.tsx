"use client";

import { useRef, useState } from "react";
import { useBranding } from "@/components/BrandingContext";
import {
  resolveEffectiveEnvironment,
  type PracticalEnvironment,
  type PracticalResult,
  type TerminalOs
} from "@/lib/ai-types";
import type { ProgrammingCombinedItem, ScreenshotMap } from "@/lib/labManualPdf";
import { pdfAllowancesEnabled } from "@/lib/pdf-download-config";
import { savePdf } from "@/lib/save-pdf";
import { sanitizeFilePart } from "@/lib/utils";

type Props = {
  subject: string;
  /** The resolved language name — never the raw "Other" select value; see lib/language.ts. */
  language: string;
  items: readonly ProgrammingCombinedItem[];
  /** Optional cosmetic execution path drawn above every practical's Output
   *  block. Absent (toggle-off) means nothing is drawn — see labManualPdf.ts. */
  executionPath?: string;
  environment?: PracticalEnvironment;
  terminalOs?: TerminalOs;
  screenshots?: ScreenshotMap;
  disabled?: boolean;
  disabledLabel?: string;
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

export default function DownloadCombinedLabManualButton({
  subject,
  language,
  items,
  executionPath,
  environment = "auto",
  terminalOs = "mac",
  screenshots,
  disabled = false,
  disabledLabel
}: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { branding } = useBranding();
  const filename = `LabDraft_${sanitizeFilePart(subject)}_Complete_Manual.pdf`;

  // See DownloadPdfButton.tsx: `busy` state alone doesn't close the
  // re-entrancy window between a click and React's next commit; a ref does.
  const inFlightRef = useRef(false);

  async function handleClick() {
    if (inFlightRef.current || disabled) return;
    inFlightRef.current = true;
    setBusy(true);
    setError(null);
    try {
      await yieldToEventLoop();
      // Dynamically imported so jsPDF (only needed once the user actually
      // downloads) doesn't bloat the initial page bundle.
      const { buildCombinedLabManualPdfResponsive } = await import("@/lib/labManualPdf");
      const resolvedEnvironment = resolveEffectiveEnvironment(environment, language, subject);
      const doc = await buildCombinedLabManualPdfResponsive(
        subject,
        language,
        items,
        branding,
        executionPath,
        resolvedEnvironment,
        screenshots,
        terminalOs,
        undefined,
        !pdfAllowancesEnabled
      );
      await savePdf(doc, filename);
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
        disabled={busy || disabled}
        className="btn-ld-primary w-full sm:w-auto"
      >
        {busy
          ? "Generating PDF..."
          : disabled
            ? disabledLabel ?? "Preparing figures..."
            : "Download Complete Lab Manual PDF"}
      </button>
      {error ? <p className="mt-2 text-sm text-ld-accent">{error}</p> : null}
    </div>
  );
}
