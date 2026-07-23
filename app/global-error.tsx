"use client";

import { useEffect } from "react";
import { SITE_BACKGROUND_COLOR } from "@/lib/site-config";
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
        style={{ backgroundColor: SITE_BACKGROUND_COLOR, color: "#1e2429" }}
      >
        <main className="mx-auto flex min-h-dvh max-w-lg flex-col items-center justify-center px-6 py-16 text-center">
          <p
            style={{
              fontSize: 11,
              fontWeight: 600,
              letterSpacing: "0.12em",
              textTransform: "uppercase",
              color: "#B85A18"
            }}
          >
            — CRITICAL ERROR
          </p>
          <h1 className="mt-2 text-2xl font-bold tracking-tight">Application error</h1>
          <p className="mt-3 text-sm leading-relaxed" style={{ color: "#5a626b" }}>
            LabDraft encountered a critical error. Please reload and try again.
          </p>
          <button
            type="button"
            onClick={reset}
            className="mt-8 rounded-xl px-5 py-3.5 text-[15px] font-semibold"
            style={{
              background: "#1e2429",
              color: "#ffffff",
              border: "1px solid #1e2429"
            }}
          >
            Reload
          </button>
        </main>
      </body>
    </html>
  );
}
