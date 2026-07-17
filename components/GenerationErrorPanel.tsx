"use client";

type Props = {
  message: string;
  onRetry: () => void;
};

/** Unambiguous failure state with an inline retry — no page refresh needed.
 *  Deliberately distinct from GenerationProgressPanel rather than a variant
 *  of it: a failure should read as "stopped, here's why", not as another
 *  step in the same sequence. */
export default function GenerationErrorPanel({ message, onRetry }: Props) {
  return (
    <div className="panel-ld p-5" role="alert">
      <div className="flex items-center gap-2 text-sm font-semibold text-ld-accent">
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden className="shrink-0">
          <circle cx="8" cy="8" r="7" stroke="currentColor" strokeWidth="1.4" />
          <path d="M8 4.5V9" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="8" cy="11.4" r="0.9" fill="currentColor" />
        </svg>
        Generation failed
      </div>
      <p className="mt-2 text-sm text-ld-text2">{message}</p>
      <button
        type="button"
        onClick={onRetry}
        className="btn-ld-ghost mt-4 w-full !py-2 !text-sm sm:w-auto sm:!px-5"
      >
        Try again
      </button>
    </div>
  );
}
