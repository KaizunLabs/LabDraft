"use client";

import { Fragment, useRef, useState } from "react";
import { useBranding } from "@/components/BrandingContext";
import type { ScreenshotMap } from "@/lib/labManualDocx";
import {
  resolveEffectiveEnvironment,
  type PracticalEnvironment,
  type PracticalResult,
  type TerminalOs
} from "@/lib/ai-types";
import { sanitizeFilePart } from "@/lib/utils";
import type { BulkManifestItem } from "@/lib/practicals/bulk-manifest";

type SingleProps = {
  variant: "single";
  subject: string;
  practicalNumber: number;
  result: PracticalResult;
  /** The resolved language name — never the raw "Other" select value; see lib/language.ts. */
  language?: string;
  environment?: PracticalEnvironment;
  terminalOs?: TerminalOs;
  screenshots?: ScreenshotMap;
  /** Custom execution path, embedded in each terminal prompt. */
  executionPath?: string;
  className?: string;
  disabled?: boolean;
  disabledLabel?: string;
};

type CombinedProps = {
  variant: "combined";
  subject: string;
  /** The resolved language name — never the raw "Other" select value; see lib/language.ts. */
  language: string;
  items: readonly (
    | { practicalNumber: number; result: PracticalResult }
    | BulkManifestItem<PracticalResult>
  )[];
  environment?: PracticalEnvironment;
  terminalOs?: TerminalOs;
  screenshots?: ScreenshotMap;
  /** Custom execution path, embedded in each terminal prompt. */
  executionPath?: string;
  className?: string;
  disabled?: boolean;
  disabledLabel?: string;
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
    if (inFlightRef.current || props.disabled) return;
    inFlightRef.current = true;
    setBusy(true);
    setError(null);
    try {
      const [{ buildCombinedLabManualDocx, buildSinglePracticalDocx }, { downloadDocx }] = await Promise.all([
        import("@/lib/labManualDocx"),
        import("@/lib/downloadDocx")
      ]);
      if (props.variant === "single") {
        const language = props.language ?? "Python";
        const resolvedEnvironment = resolveEffectiveEnvironment(props.environment ?? "auto", language, props.subject);
        const doc = buildSinglePracticalDocx(
          props.subject,
          props.practicalNumber,
          props.result,
          language,
          branding,
          resolvedEnvironment,
          props.screenshots,
          props.executionPath,
          props.terminalOs ?? "mac"
        );
        await downloadDocx(
          doc,
          `LabDraft_${sanitizeFilePart(props.subject)}_Practical_${props.practicalNumber}.docx`
        );
      } else {
        const resolvedEnvironment = resolveEffectiveEnvironment(
          props.environment ?? "auto",
          props.language,
          props.subject
        );
        const doc = buildCombinedLabManualDocx(
          props.subject,
          props.language,
          props.items,
          branding,
          resolvedEnvironment,
          props.screenshots,
          props.executionPath,
          props.terminalOs ?? "mac"
        );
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
        disabled={busy || props.disabled}
        className={`btn-ld-ghost w-full sm:w-auto ${props.className ?? ""}`.trim()}
      >
        {busy
          ? "Preparing DOCX..."
          : props.disabled
            ? props.disabledLabel ?? "Preparing figures..."
          : props.variant === "single"
            ? "Download as Word (DOCX)"
            : "Download Complete Manual as Word (DOCX)"}
      </button>
      {error ? <p className="mt-2 text-sm text-ld-accent">{error}</p> : null}
    </Fragment>
  );
}
