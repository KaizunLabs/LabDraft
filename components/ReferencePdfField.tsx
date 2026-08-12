"use client";

import { useRef, useState } from "react";
import type { ReferenceProfile } from "@/lib/reference-profile";
import { Upload } from "@/lib/icons";

type Props = {
  profile: ReferenceProfile | null | undefined;
  onProfileChange: (profile: ReferenceProfile | undefined) => void;
};

export default function ReferencePdfField({ profile, onProfileChange }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  async function handleFile(file: File | null) {
    if (!file) return;
    setBusy(true);
    setError(null);

    const formData = new FormData();
    formData.append("file", file);

    try {
      const res = await fetch("/api/analyze-reference", {
        method: "POST",
        body: formData
      });

      const contentType = res.headers.get("content-type");
      if (contentType && contentType.includes("application/json")) {
        const data = await res.json();
        if (!res.ok || !data.ok) {
          throw new Error(data.error || "Could not analyze reference PDF.");
        }
        onProfileChange(data.profile);
      } else {
        const text = await res.text();
        throw new Error(
          `Unexpected server response (${res.status}): ${text.slice(0, 100)}`
        );
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to parse reference file.");
      onProfileChange(undefined);
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div className="rounded-ldSm border border-ld-border bg-ld-surface p-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-ld-accent">
            OPTIONAL FEATURE
          </span>
          <h3 className="text-ld14 font-medium text-ld-text">Reference Format PDF</h3>
        </div>
        {!profile ? (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={busy}
            className="flex items-center gap-2 rounded-ldXs bg-ld-elevated px-3 py-1.5 text-ld12 font-medium text-ld-text transition-colors hover:border-ld-accent disabled:opacity-50"
          >
            <Upload size={14} />
            {busy ? "Analyzing PDF..." : "Upload Sample PDF"}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onProfileChange(undefined)}
            className="text-ld12 font-medium text-ld-accent hover:underline"
          >
            Clear Reference
          </button>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="application/pdf,.pdf"
        className="hidden"
        onChange={(e) => handleFile(e.target.files?.[0] ?? null)}
      />

      {error ? <p className="mt-2 text-xs text-ld-accent">{error}</p> : null}

      {!profile && !busy ? (
        <p className="mt-2 text-ld12 text-ld-text2 leading-relaxed">
          Upload a sample PDF or previous lab manual from your college to match its branding, section structure, and visual format.
        </p>
      ) : null}

      {busy ? (
        <div className="mt-3 flex items-center gap-2 text-ld12 text-ld-text2">
          <div className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-ld-accent border-t-transparent" />
          <span>Analyzing document layout, institution branding, and section structure...</span>
        </div>
      ) : null}

      {profile ? (
        <div className="mt-3 rounded-ldXs border border-ld-border/80 bg-ld-elevated/60 p-3 text-ld12">
          <div className="font-medium text-ld-text">
            ✓ Reference Profile Extracted
          </div>
          <div className="mt-1.5 grid gap-1 text-ld-text2">
            <div>
              <span className="font-semibold text-ld-text">Institution:</span>{" "}
              {profile.branding.institutionName}
            </div>
            <div>
              <span className="font-semibold text-ld-text">Sections:</span>{" "}
              {profile.sections.join(" → ")}
            </div>
            <div>
              <span className="font-semibold text-ld-text">Terminal Style:</span>{" "}
              {profile.visuals.terminalOs === "windows" ? "Windows PowerShell" : "macOS Terminal"}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
