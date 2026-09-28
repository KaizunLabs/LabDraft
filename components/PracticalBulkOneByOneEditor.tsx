"use client";

import CharCounter from "@/components/CharCounter";
import { MAX_PROGRAMMING_AIM_LENGTH } from "@/lib/ai-types";
import type { BulkRow } from "@/hooks/useBulkPracticalGeneration";

export default function PracticalBulkOneByOneEditor({
  bulkRows,
  onAddRow,
  onRemoveRow,
  onUpdateRow,
  highlightEmptyAims = false,
  maxAimLength = MAX_PROGRAMMING_AIM_LENGTH
}: {
  bulkRows: BulkRow[];
  onAddRow: () => void;
  onRemoveRow: (id: string) => void;
  onUpdateRow: (id: string, patch: Partial<Pick<BulkRow, "practicalNumber" | "aim">>) => void;
  /** True right after a submit attempt that failed because no row had an
   *  aim filled in — highlights every currently-empty row so it's obvious
   *  which ones need attention. */
  highlightEmptyAims?: boolean;
  maxAimLength?: number;
}) {
  return (
    <div className="mt-6 space-y-3">
      {bulkRows.map((row) => {
        const invalid = highlightEmptyAims && !row.aim.trim();
        return (
          <div key={row.id} className="panel-ld flex flex-col gap-3 sm:flex-row sm:items-end">
            <label className="block shrink-0 sm:w-28">
              <div className="mb-1 text-xs font-medium text-ld-text2">Practical no.</div>
              <input
                type="number"
                min={1}
                value={row.practicalNumber}
                onChange={(e) => onUpdateRow(row.id, { practicalNumber: Number(e.target.value) })}
                className="input-ld py-2"
              />
            </label>
            <label className="block min-w-0 flex-1">
              <div className="mb-1 flex items-center justify-between">
                <span className="text-xs font-medium text-ld-text2">Aim</span>
                <CharCounter value={row.aim} max={maxAimLength} />
              </div>
              <textarea
                value={row.aim}
                onChange={(e) => onUpdateRow(row.id, { aim: e.target.value })}
                rows={2}
                className={`input-ld min-h-[96px] resize-y py-2 text-sm${invalid ? " input-ld-invalid" : ""}`}
                maxLength={maxAimLength}
                placeholder="Aim for this practical..."
                aria-invalid={invalid}
              />
              {invalid ? <p className="mt-1 text-xs text-ld-accent">Aim is required.</p> : null}
            </label>
            <button
              type="button"
              onClick={() => onRemoveRow(row.id)}
              disabled={bulkRows.length <= 1}
              className="btn-ld-ghost shrink-0 px-3 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-40"
            >
              Delete
            </button>
          </div>
        );
      })}
      <button
        type="button"
        onClick={onAddRow}
        className="btn-ld-ghost inline-flex w-full items-center justify-center border-dashed sm:w-auto"
      >
        + Add Another Practical
      </button>
    </div>
  );
}
