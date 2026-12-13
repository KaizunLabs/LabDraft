"use client";

import { Fragment, useRef, useState } from "react";
import { useBranding } from "@/components/BrandingContext";
import GenerationProgress from "@/components/GenerationProgress";
import { useExportProgress } from "@/hooks/useExportProgress";
import type { PracticalEnvironment, PracticalResult, TerminalOs } from "@/lib/ai-types";
import { resolveEffectiveEnvironment } from "@/lib/ai-types";
import type { ScreenshotMap } from "@/lib/labManualPdf";
import { pdfAllowancesEnabled } from "@/lib/pdf-download-config";
import { savePdf } from "@/lib/save-pdf";
import { sanitizeFilePart } from "@/lib/utils";

type Props = {
  subject: string;
  practicalNumber: number;
  result: PracticalResult;
  /** The resolved language name — never the raw "Other" select value; see lib/language.ts. */
  language?: string;
  /** Optional cosmetic execution path drawn above the Output block. Absent
   *  (toggle-off) means nothing is drawn — see labManualPdf.ts. */
  executionPath?: string;
  /** Raw "auto"/ide/linux/kali selection — resolved against language/subject
   *  here (resolveEffectiveEnvironment is idempotent on an already-resolved
   *  value), so callers can pass either the raw form field or the resolved
   *  value interchangeably. */
  environment?: PracticalEnvironment;
  terminalOs?: TerminalOs;
  screenshots?: ScreenshotMap;
  disabled?: boolean;
  className?: string;
};

/** Lets one event-loop tick pass (and a paint with it) before the synchronous
 *  jsPDF build blocks the main thread — otherwise the "Generating..." label
 *  never gets a chance to render and stacked clicks queue up overlapping
 *  builds+downloads once the block finally clears.
 *  Deliberately setTimeout, not requestAnimationFrame: rAF is fully paused
 *  for the lifetime of a hidden/backgrounded document (spec behavior), so a
 *  user switching tabs right after clicking would leave the button stuck on
 *  "Generating..." forever. setTimeout is only throttled in that case, never
 *  suspended indefinitely. */
function yieldToEventLoop(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

export default function DownloadPdfButton({
  subject,
  practicalNumber,
  result,
  language = "Python",
  executionPath,
  environment = "auto",
  terminalOs = "mac",
  screenshots,
  disabled = false,
  className = ""
}: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { branding } = useBranding();
  const filename = `LabDraft_${sanitizeFilePart(subject)}_Practical_${practicalNumber}.pdf`;

  // Guards re-entrancy synchronously. `busy` (state) only blocks the button
  // visually/via `disabled` — it doesn't take effect until React commits the
  // next render, so two clicks arriving before that commit (e.g. a double
  // click, or a script firing clicks faster than a frame) would both read
  // the same stale `busy=false` and both proceed. A ref mutates immediately,
  // closing that window regardless of render timing.
  const inFlightRef = useRef(false);
  const exportProgress = useExportProgress("pdf");

  async function handleClick() {
    if (inFlightRef.current || disabled) return;
    inFlightRef.current = true;
    setBusy(true);
    setError(null);
    exportProgress.begin();
    let ok = false;
    try {
      await yieldToEventLoop();
      // Dynamically imported so jsPDF (only needed once the user actually
      // downloads) doesn't bloat the initial page bundle.
      const { buildSinglePracticalPdf } = await import("@/lib/labManualPdf");
      exportProgress.mark("render");
      // A second yield so "Rendering PDF" actually paints before the
      // synchronous build takes the main thread.
      await yieldToEventLoop();
      const resolvedEnvironment = resolveEffectiveEnvironment(environment, language, subject);
      const doc = buildSinglePracticalPdf(
        subject,
        practicalNumber,
        result,
        language,
        branding,
        executionPath,
        resolvedEnvironment,
        screenshots,
        terminalOs,
        !pdfAllowancesEnabled
      );
      await savePdf(doc, filename);
      exportProgress.mark("download");
      ok = true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not generate the PDF. Please try again.");
    } finally {
      inFlightRef.current = false;
      setBusy(false);
      exportProgress.finish(ok);
    }
  }

  return (
    <Fragment>
      <button
        type="button"
        onClick={handleClick}
        disabled={busy || disabled}
        className={`btn-ld-primary w-full sm:w-auto ${className}`.trim()}
      >
        {busy ? "Generating PDF..." : disabled ? "Preparing figures..." : "Download as PDF"}
      </button>
      {exportProgress.active ? (
        <GenerationProgress stages={exportProgress.stages} phase="loading" className="mt-3" />
      ) : null}
      {error ? <p className="mt-2 text-sm text-ld-accent">{error}</p> : null}
    </Fragment>
  );
}
