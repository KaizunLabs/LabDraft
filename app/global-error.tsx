"use client";

import { useEffect } from "react";
import { SITE_BACKGROUND_COLOR, SITE_THEME_COLOR } from "@/lib/site-config";
import "./globals.css";

export default function GlobalError({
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
    <html lang="en">
      <body
        className="font-sans antialiased"
        style={{ backgroundColor: SITE_BACKGROUND_COLOR, color: "#e8eaed" }}
      >
        <main className="mx-auto flex min-h-dvh max-w-lg flex-col items-center justify-center px-6 py-16 text-center">
          <p
            style={{
              fontSize: 11,
              fontWeight: 500,
              letterSpacing: "0.12em",
              textTransform: "uppercase",
              color: "#4a4f5a"
            }}
          >
            — CRITICAL ERROR
          </p>
          <h1 className="mt-2 text-2xl font-bold tracking-tight">Application error</h1>
          <p className="mt-3 text-sm leading-relaxed" style={{ color: "#8b9099" }}>
            LabDraft encountered a critical error. Please reload and try again.
          </p>
          <button
            type="button"
            onClick={reset}
            className="mt-8 rounded-xl px-5 py-3.5 text-[15px] font-semibold"
            style={{
              background: "linear-gradient(135deg, rgba(197,201,208,0.9) 0%, rgba(180,185,192,0.85) 100%)",
              color: SITE_THEME_COLOR,
              border: "1px solid rgba(255,255,255,0.3)"
            }}
          >
            Reload
          </button>
        </main>
      </body>
    </html>
  );
}
