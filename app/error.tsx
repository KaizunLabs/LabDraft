"use client";

import { useEffect } from "react";

export default function Error({
  error,
  reset
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[LabDraft]", error);
  }, [error]);

  return (
    <main className="page-fade-in mx-auto flex min-h-[60vh] max-w-lg flex-col items-center justify-center px-6 py-16 text-center">
      <p className="section-kicker">— ERROR</p>
      <h1 className="mt-2 text-2xl font-bold tracking-tight text-ld-text">Something went wrong</h1>
      <p className="mt-3 text-sm leading-relaxed text-ld-text2">
        An unexpected error occurred. Please try again.
      </p>
      <button type="button" onClick={reset} className="btn-ld-primary mt-8">
        Try again
      </button>
    </main>
  );
}
