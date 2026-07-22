"use client";

import { useRef, useState } from "react";
import { processScreenshotFile, type ScreenshotAsset } from "@/lib/screenshots";

type Props = {
  hint: string;
  asset?: ScreenshotAsset;
  onAttach: (asset: ScreenshotAsset) => void;
  onRemove: () => void;
};

/**
 * The "[Insert screenshot: ...]" affordance rendered under a terminal step
 * that has a screenshotHint: a placeholder until the student attaches their
 * own real capture (processScreenshotFile — lib/screenshots.ts), then a
 * thumbnail with Replace/Remove. Purely client-side; the attached asset is
 * threaded into the PDF/DOCX exports by the parent form/hook.
 */
export default function ScreenshotSlot({ hint, asset, onAttach, onRemove }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  async function handleFile(file: File | null) {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const processed = await processScreenshotFile(file);
      onAttach(processed);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not attach that image.");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div className="mt-2 rounded-lg border border-dashed border-ld-border bg-ld-elevated/40 p-3">
      {asset ? (
        <div className="flex items-start gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element -- a locally attached data URL, not a remote asset */}
          <img
            src={asset.dataUrl}
            alt={hint}
            className="max-h-40 rounded-md border border-ld-border object-contain"
          />
          <div className="flex flex-col gap-1">
            <span className="text-xs text-ld-text2">{hint}</span>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="text-xs font-semibold text-ld-secondary hover:underline"
              >
                Replace
              </button>
              <button
                type="button"
                onClick={onRemove}
                className="text-xs font-semibold text-ld-accent hover:underline"
              >
                Remove
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-1 py-2 text-center">
          <span className="text-xs italic text-ld-muted">[Insert screenshot: {hint}]</span>
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={busy}
            className="text-xs font-semibold text-ld-secondary hover:underline disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy ? "Processing..." : "Attach screenshot"}
          </button>
        </div>
      )}
      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg"
        className="hidden"
        onChange={(e) => handleFile(e.target.files?.[0] ?? null)}
      />
      {error ? <p className="mt-1 text-xs text-ld-accent">{error}</p> : null}
    </div>
  );
}
