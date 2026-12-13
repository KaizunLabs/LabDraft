"use client";

import { Fragment, useRef, useState } from "react";
import { useBranding } from "@/components/BrandingContext";
import GenerationProgress from "@/components/GenerationProgress";
import { useExportProgress } from "@/hooks/useExportProgress";
import type { GeneralPracticalResult } from "@/lib/general-practical";
import type { GeneralCombinedItem, ScreenshotMap } from "@/lib/labManualPdf";
import { pdfAllowancesEnabled } from "@/lib/pdf-download-config";
import { savePdf } from "@/lib/save-pdf";
import { sanitizeFilePart } from "@/lib/utils";

type SingleProps = {
  variant?: "single";
  subject: string;
  practicalNumber: number;
  /** The practical/experiment title — used for the heading and index entry. */
  title: string;
  result: GeneralPracticalResult;
  /** Generated/attached figures for this practical, keyed by figureSlotKey. */
  screenshots?: ScreenshotMap;
  /** Optional institution name from ReferenceProfile to override the document header. */
  referenceInstitution?: string;
  className?: string;
  disabled?: boolean;
  disabledLabel?: string;
};

type CombinedProps = {
  variant: "combined";
  subject: string;
  categoryLabel: string;
  items: readonly GeneralCombinedItem[];
  screenshots?: ScreenshotMap;
  className?: string;
  disabled?: boolean;
  disabledLabel?: string;
};

type Props = SingleProps | CombinedProps;

/** See DownloadPdfButton.tsx for why this is setTimeout, not rAF. */
function yieldToEventLoop(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

/** General Practical counterpart of DownloadPdfButton — same variant prop
 *  pattern (single vs combined) as DownloadDocxButton, so all four download
 *  buttons share one API shape (item 4's "consistent buttons" ask). */
export default function DownloadGeneralPdfButton(props: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { branding } = useBranding();

  // See DownloadPdfButton.tsx: `busy` state alone doesn't close the
  // re-entrancy window between a click and React's next commit; a ref does.
  const inFlightRef = useRef(false);
  const exportProgress = useExportProgress("pdf");

  async function handleClick() {
    if (inFlightRef.current || props.disabled) return;
    inFlightRef.current = true;
    setBusy(true);
    setError(null);
    exportProgress.begin();
    let ok = false;
    try {
      await yieldToEventLoop();
      if (props.variant === "combined") {
        const { buildCombinedGeneralManualPdf } = await import("@/lib/labManualPdf");
        exportProgress.mark("render");
        // Second yield so "Rendering PDF" paints before the synchronous build.
        await yieldToEventLoop();
        const doc = buildCombinedGeneralManualPdf(props.subject, props.categoryLabel, props.items, branding, props.screenshots, !pdfAllowancesEnabled);
        await savePdf(doc, `LabDraft_${sanitizeFilePart(props.subject)}_Complete_Manual.pdf`);
      } else {
        const { buildGeneralPracticalPdf } = await import("@/lib/labManualPdf");
        exportProgress.mark("render");
        await yieldToEventLoop();
        const doc = buildGeneralPracticalPdf(
          props.subject,
          props.practicalNumber,
          props.title,
          props.result,
          branding,
          props.screenshots,
          props.referenceInstitution,
          !pdfAllowancesEnabled
        );
        await savePdf(doc, `LabDraft_${sanitizeFilePart(props.subject)}_Practical_${props.practicalNumber}.pdf`);
      }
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
        disabled={busy || props.disabled}
        className={`btn-ld-primary w-full sm:w-auto ${props.className ?? ""}`.trim()}
      >
        {busy
          ? "Generating PDF..."
          : props.disabled
            ? props.disabledLabel ?? "Preparing figures..."
          : props.variant === "combined"
            ? "Download Complete Manual PDF"
            : "Download as PDF"}
      </button>
      {exportProgress.active ? (
        <GenerationProgress stages={exportProgress.stages} phase="loading" className="mt-3" />
      ) : null}
      {error ? <p className="mt-2 text-sm text-ld-accent">{error}</p> : null}
    </Fragment>
  );
}
