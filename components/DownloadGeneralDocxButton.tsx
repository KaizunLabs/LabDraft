"use client";

import { Fragment, useRef, useState } from "react";
import { useBranding } from "@/components/BrandingContext";
import type { GeneralPracticalResult } from "@/lib/general-practical";
import type { ScreenshotMap } from "@/lib/labManualPdf";
import { sanitizeFilePart } from "@/lib/utils";
import type { BulkManifestItem } from "@/lib/practicals/bulk-manifest";

type SingleProps = {
  variant?: "single";
  subject: string;
  practicalNumber: number;
  /** The practical/experiment title — used for the document heading. */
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
  items: readonly (
    | { practicalNumber: number; title: string; result: GeneralPracticalResult }
    | BulkManifestItem<GeneralPracticalResult>
  )[];
  screenshots?: ScreenshotMap;
  className?: string;
  disabled?: boolean;
  disabledLabel?: string;
};

type Props = SingleProps | CombinedProps;

/** General Practical counterpart of DownloadDocxButton — same variant prop
 *  pattern (single vs combined) so all four download buttons share one API shape. */
export default function DownloadGeneralDocxButton(props: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { branding } = useBranding();

  // See DownloadPdfButton.tsx: `busy` state alone doesn't close the
  // re-entrancy window between a click and React's next commit; a ref does.
  const inFlightRef = useRef(false);

  async function handleClick() {
    if (inFlightRef.current || props.disabled) return;
    inFlightRef.current = true;
    setBusy(true);
    setError(null);
    try {
      const [{ buildCombinedGeneralManualDocx, buildGeneralPracticalDocx }, { downloadDocx }] = await Promise.all([
        import("@/lib/labManualDocx"),
        import("@/lib/downloadDocx")
      ]);
      if (props.variant === "combined") {
        const doc = buildCombinedGeneralManualDocx(props.subject, props.categoryLabel, props.items, branding, props.screenshots);
        await downloadDocx(doc, `LabDraft_${sanitizeFilePart(props.subject)}_Complete_Manual.docx`);
      } else {
        const doc = buildGeneralPracticalDocx(
          props.subject,
          props.practicalNumber,
          props.title,
          props.result,
          branding,
          props.screenshots,
          props.referenceInstitution
        );
        await downloadDocx(
          doc,
          `LabDraft_${sanitizeFilePart(props.subject)}_Practical_${props.practicalNumber}.docx`
        );
      }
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
        disabled={busy || props.disabled}
        className={`btn-ld-ghost w-full sm:w-auto ${props.className ?? ""}`.trim()}
      >
        {busy
          ? "Preparing DOCX..."
          : props.disabled
            ? props.disabledLabel ?? "Preparing figures..."
          : props.variant === "combined"
            ? "Download Complete Manual as Word (DOCX)"
            : "Download as Word (DOCX)"}
      </button>
      {error ? <p className="mt-2 text-sm text-ld-accent">{error}</p> : null}
    </Fragment>
  );
}
