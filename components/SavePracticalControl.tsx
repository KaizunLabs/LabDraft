"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { useAuthSession } from "@/components/auth/useAuthSession";
import { readApiResponse } from "@/lib/api-client";
import type { SavedLabType } from "@/lib/lab-types";
import { APP_VERSION } from "@/lib/app-version";

export type SaveCandidate = {
  result: object;
  labType: SavedLabType;
  title: string;
  subject: string;
  language?: string;
  prompt: string;
  metadata: Record<string, unknown>;
};

/** Explicit saves retain the exact result snapshot and id across network retries. */
export default function SavePracticalControl({ items, disabled = false }: { items: SaveCandidate[]; disabled?: boolean }) {
  const { user, ready } = useAuthSession();
  const drafts = useRef(new WeakMap<object, Record<string, unknown>>());
  const inFlight = useRef(false);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<Map<object, string>>(new Map());
  const [error, setError] = useState("");
  const remaining = items.filter((item) => !saved.has(item.result));
  if (!items.length || !ready) return null;
  if (!user) return (
    <p className="mt-3 text-xs text-ld-text2">
      <Link className="underline" href="/auth/login?next=%2Fpractical">Sign in</Link> to save practicals to your library.
    </p>
  );

  async function save() {
    if (inFlight.current || disabled) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      for (const item of remaining) {
        let draft = drafts.current.get(item.result);
        if (!draft) {
          draft = {
            id: crypto.randomUUID(),
            labType: item.labType,
            title: item.title.slice(0, 200),
            subject: item.subject,
            language: item.language ?? null,
            prompt: item.prompt,
            generatedResult: structuredClone(item.result),
            metadata: structuredClone(item.metadata),
            generationVersion: APP_VERSION
          };
          drafts.current.set(item.result, draft);
        }
        const response = await fetch("/api/v1/practicals", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(draft),
          signal: AbortSignal.timeout(20_000)
        });
        const parsed = await readApiResponse<{ data: { id: string } }>(response);
        if (!parsed.ok) throw new Error(parsed.error);
        if (!parsed.data.data?.id) throw new Error("The save could not be confirmed. Please retry.");
        const id = parsed.data.data.id;
        setSaved((previous) => new Map(previous).set(item.result, id));
      }
    } catch (err) {
      setError(err instanceof Error && err.name !== "TimeoutError" ? err.message : "The save could not be confirmed. Retry to safely resume.");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return <div className="mt-4">
    <div className="flex flex-wrap items-center gap-3">
      <button type="button" className="btn-ld-outline" disabled={disabled || busy || !remaining.length} onClick={save}>
        {busy ? "Saving…" : !remaining.length ? "Saved to library" : items.length === 1 ? "Save to library" : `Save ${remaining.length} completed practicals`}
      </button>
      {saved.size > 0 && <Link className="text-xs text-ld-text2 underline" href="/dashboard/practicals">Open library</Link>}
    </div>
    <p className="mt-2 text-xs text-ld-text2" role="status">{items.length - remaining.length} of {items.length} saved. Generation and downloads do not save automatically.</p>
    {error && <p className="mt-2 text-sm text-ld-danger" role="alert">{error}</p>}
  </div>;
}
