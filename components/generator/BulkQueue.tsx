import type { BulkProgressState } from "@/hooks/useBulkPracticalGeneration";
import { statusOf, type ItemStatus, type QueueItem } from "@/components/generator/bulk-status";
import Eyebrow from "@/components/ui/Eyebrow";
import { MAX_BULK_PRACTICALS } from "@/lib/bulk-limits";

const STATUS_LABEL: Record<ItemStatus, string> = {
  queued: "Queued",
  generating: "Generating",
  done: "Done",
  failed: "Failed"
};

const STATUS_CLASS: Record<ItemStatus, string> = {
  queued: "text-ld-rdFaint",
  generating: "text-ld-accent",
  done: "text-ld-text2",
  failed: "text-ld-danger"
};

export default function BulkQueue({
  items,
  progress,
  doneNumbers,
  failedNumbers,
  generating
}: {
  items: QueueItem[];
  progress: BulkProgressState;
  /** Practical numbers that produced a result. */
  doneNumbers: ReadonlySet<number>;
  /** Practical numbers that failed and are eligible for retry. */
  failedNumbers: ReadonlySet<number>;
  generating: boolean;
}) {
  const overCap = items.length > MAX_BULK_PRACTICALS;

  return (
    <div className="min-w-0">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <Eyebrow tone={generating ? "accent" : "muted"}>
          {generating ? "Generating" : "Queue"}
        </Eyebrow>
        <span
          className={`font-mono text-ld10 tabular-nums tracking-ldEyebrow ${
            overCap ? "text-ld-danger" : "text-ld-rdFaint"
          }`}
        >
          {items.length} / {MAX_BULK_PRACTICALS}
        </span>
      </div>

      <div className="rounded-ldMd border border-ld-border bg-ld-surface">
        {items.length === 0 ? (
          // Empty is the normal starting state, not an error: the queue fills
          // as aims are entered, pasted or parsed from a file.
          <p className="px-4 py-10 text-center text-ld12 leading-relaxed text-ld-rdFaint">
            Practicals appear here as you add them.
            <br />
            Up to {MAX_BULK_PRACTICALS} per run.
          </p>
        ) : (
          <ol className="list-none p-0">
            {items.map((item, i) => {
              const status = statusOf(item, i, progress, doneNumbers, failedNumbers, generating);
              const beyondCap = i >= MAX_BULK_PRACTICALS;
              return (
                <li
                  key={`${item.number}-${i}`}
                  className={`flex items-start gap-3 border-b border-ld-border px-4 py-3 last:border-b-0 ${
                    beyondCap ? "opacity-50" : ""
                  }`}
                >
                  <span className="w-6 shrink-0 pt-0.5 text-right font-mono text-ld10 tabular-nums text-ld-rdFaint">
                    {String(item.number).padStart(2, "0")}
                  </span>
                  <span className="min-w-0 flex-1 text-ld12 leading-relaxed text-ld-text2">
                    <span className="line-clamp-2">{item.label}</span>
                  </span>
                  <span
                    className={`shrink-0 pt-0.5 font-mono text-ld10 uppercase tracking-ldEyebrow ${STATUS_CLASS[status]}`}
                  >
                    {/* A pulsing dot marks the row actually in flight — the
                        one thing worth drawing the eye to in a long list. */}
                    {status === "generating" && (
                      <span
                        aria-hidden="true"
                        className="mr-1.5 inline-block h-1.5 w-1.5 animate-btn-pulse rounded-ldPill bg-ld-accent align-middle"
                      />
                    )}
                    {STATUS_LABEL[status]}
                  </span>
                </li>
              );
            })}
          </ol>
        )}
      </div>

      {overCap && (
        <p role="alert" className="mt-2 font-mono text-ld10 uppercase tracking-ldEyebrow text-ld-danger">
          Over the {MAX_BULK_PRACTICALS}-practical limit — the extra rows will be refused.
        </p>
      )}

      {progress && (
        <p className="mt-3 font-mono text-ld10 uppercase tracking-ldEyebrow text-ld-rdFaint">
          {progress.phase === "waiting"
            ? "Some practicals are waiting for free AI capacity before retrying"
            : progress.phase === "pausing"
            ? `Pausing before ${progress.current} of ${progress.total}`
            : progress.phase === "retrying"
              ? `Retrying ${progress.current} of ${progress.total}`
              : `Generating ${progress.current} of ${progress.total}`}
        </p>
      )}
    </div>
  );
}
