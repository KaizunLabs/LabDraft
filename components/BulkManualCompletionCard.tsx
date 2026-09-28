"use client";

import { useState } from "react";
import {
  emptyManualDraft,
  type ManualPracticalDraft,
  type ManualSectionKey
} from "@/lib/practicals/bulk-manifest";

const LABELS: Record<ManualSectionKey, string> = {
  aim: "Aim",
  theory: "Theory",
  algorithm: "Algorithm",
  code: "Code",
  output: "Output",
  conclusion: "Conclusion"
};

type Props = {
  practicalNumber: number;
  originalTitleOrAim: string;
  failureReason?: string;
  sections: readonly ManualSectionKey[];
  busy?: boolean;
  onRetry: (practicalNumber: number) => void | Promise<void>;
  onCompleteManually: (practicalNumber: number, draft: ManualPracticalDraft) => boolean;
};

export default function BulkManualCompletionCard({
  practicalNumber,
  originalTitleOrAim,
  failureReason,
  sections,
  busy = false,
  onRetry,
  onCompleteManually
}: Props) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(() => emptyManualDraft(originalTitleOrAim));
  const [error, setError] = useState<string | null>(null);

  function saveManualEntry() {
    if (!onCompleteManually(practicalNumber, draft)) {
      setError("Add an aim and at least one relevant section before saving.");
      return;
    }
    setError(null);
    setEditing(false);
  }

  return (
    <article className="panel-ld border border-ld-danger/25" data-practical-slot={practicalNumber}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-ld-danger">
            Generation failed
          </p>
          <h3 className="mt-1 text-sm font-semibold text-ld-text">
            Practical {practicalNumber} — {originalTitleOrAim}
          </h3>
          <p className="mt-1 text-sm text-ld-text2">
            {failureReason ?? "Generation could not be completed."}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <button
            type="button"
            className="btn-ld-ghost"
            disabled={busy}
            onClick={() => onRetry(practicalNumber)}
          >
            Retry generation
          </button>
          <button
            type="button"
            className="btn-ld-ghost"
            disabled={busy}
            aria-expanded={editing}
            onClick={() => setEditing((value) => !value)}
          >
            Add/paste manually
          </button>
        </div>
      </div>

      {editing ? (
        <div className="mt-4 border-t border-ld-border pt-4">
          <p className="text-xs text-ld-text2">
            The practical number and original title stay fixed. Manually supplied output is not
            runtime verified.
          </p>
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            {sections.map((section) => (
              <label key={section} className={section === "code" || section === "output" ? "md:col-span-2" : ""}>
                <span className="mb-1 block text-xs font-semibold text-ld-text">
                  {LABELS[section]}
                </span>
                <textarea
                  value={draft[section]}
                  onChange={(event) => {
                    setDraft((current) => ({ ...current, [section]: event.target.value }));
                    setError(null);
                  }}
                  rows={section === "code" || section === "output" ? 6 : 3}
                  className={`input-ld resize-y text-sm${section === "code" || section === "output" ? " font-mono" : ""}`}
                />
              </label>
            ))}
          </div>
          {error ? <p className="mt-2 text-sm text-ld-danger">{error}</p> : null}
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className="btn-ld-primary" onClick={saveManualEntry}>
              Save manual completion
            </button>
            <button type="button" className="btn-ld-ghost" onClick={() => setEditing(false)}>
              Cancel
            </button>
          </div>
        </div>
      ) : null}
    </article>
  );
}
