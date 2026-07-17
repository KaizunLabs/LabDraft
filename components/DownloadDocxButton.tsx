"use client";

import { Fragment, useRef, useState } from "react";
import { useBranding } from "@/components/BrandingContext";
import {
  buildCombinedLabManualDocx,
  buildSinglePracticalDocx,
  downloadDocx
} from "@/lib/labManualDocx";
import type { PracticalResult } from "@/lib/ai-types";
import { sanitizeFilePart } from "@/lib/utils";

type SingleProps = {
  variant: "single";
  subject: string;
  practicalNumber: number;
  result: PracticalResult;
  /** The resolved language name — never the raw "Other" select value; see lib/language.ts. */
  language?: string;
  className?: string;
};

type CombinedProps = {
  variant: "combined";
  subject: string;
  /** The resolved language name — never the raw "Other" select value; see lib/language.ts. */
  language: string;
  items: { practicalNumber: number; result: PracticalResult }[];
  className?: string;
};

type Props = SingleProps | CombinedProps;

export default function DownloadDocxButton(props: Props) {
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
      if (props.variant === "single") {
        const doc = buildSinglePracticalDocx(
          props.subject,
          props.practicalNumber,
          props.result,
          props.language ?? "Python",
          branding
        );
        await downloadDocx(
          doc,
          `LabDraft_${sanitizeFilePart(props.subject)}_Practical_${props.practicalNumber}.docx`
        );
      } else {
        const doc = buildCombinedLabManualDocx(props.subject, props.language, props.items, branding);
        await downloadDocx(
          doc,
          `LabDraft_${sanitizeFilePart(props.subject)}_Complete_Manual.docx`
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
        disabled={busy}
        className={`btn-ld-ghost w-full sm:w-auto ${props.className ?? ""}`.trim()}
      >
        {busy
          ? "Preparing DOCX..."
          : props.variant === "single"
            ? "Download as Word (DOCX)"
            : "Download Complete Manual as Word (DOCX)"}
      </button>
      {error ? <p className="mt-2 text-sm text-ld-accent">{error}</p> : null}
    </Fragment>
  );
}
