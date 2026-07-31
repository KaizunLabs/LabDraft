"use client";

import { useEffect } from "react";

import Eyebrow from "@/components/ui/Eyebrow";
import { Button } from "@/components/ui/Button";
import ButtonLink from "@/components/ui/ButtonLink";

/**
 * Route-level error boundary for the generator.
 *
 * `/practical` is a client component doing async work (four generation hooks,
 * file parsing, deep-link parsing). Before this, anything thrown during render
 * or in an effect bubbled all the way to the global app/error.tsx, which
 * replaces the entire page including the shell — so a recoverable failure in
 * one form looked like the whole app had died.
 *
 * Scoping the boundary here keeps the sidebar and header mounted, so the user
 * can navigate away instead of being stranded.
 *
 * `reset()` is React's own retry: it re-renders the segment. That is a real
 * recovery path, not a swallowed error — the error is still logged, and if it
 * throws again the boundary catches it again.
 */
export default function GeneratorError({
  error,
  reset
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Logged rather than silently discarded. In production the digest is the
    // only handle on the server-side stack, so it must reach the console.
    console.error("[LabDraft Generator] route error:", error);
  }, [error]);

  return (
    <main className="page-fade-in relative min-h-screen bg-ld-bg text-ld-text">
      <div className="relative z-[1] mx-auto flex min-h-[60vh] max-w-2xl flex-col justify-center px-6 py-16">
        <Eyebrow>Generator</Eyebrow>
        <h1 className="mt-3 font-display text-ldTitle font-bold text-ld-text">
          Something went wrong loading the generator
        </h1>
        <p className="mt-3 text-ld13 leading-relaxed text-ld-text2">
          Nothing you had saved is affected. Try again — if it keeps happening, start over from
          the home page.
        </p>

        {error.digest && (
          <p className="mt-4 font-mono text-ld10 uppercase tracking-ldEyebrow text-ld-rdFaint">
            Reference {error.digest}
          </p>
        )}

        <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
          <Button variant="primary" onClick={reset}>
            Try again
          </Button>
          <ButtonLink variant="secondary" href="/">
            Back to home
          </ButtonLink>
        </div>
      </div>
    </main>
  );
}
