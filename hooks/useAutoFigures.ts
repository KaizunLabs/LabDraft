"use client";

import { useEffect, useRef } from "react";
import type { ScreenshotSpec } from "@/lib/ai-types";
import type { ScreenshotAsset } from "@/lib/screenshots";
import { renderSpecToPng } from "@/lib/screenshots/render";

export type PendingFigure = { slotKey: string; spec: ScreenshotSpec };

/**
 * Headless counterpart of GeneratedFigures' auto-render effect, for flows
 * that export without ever showing the practical on screen — the General Lab
 * bulk form goes straight from "generated" to "download", so without this its
 * figures would only ever reach the PDF/DOCX as dashed placeholders.
 *
 * Same guarantees as the on-screen path: sequential (to keep the main thread
 * responsive), never overwrites an already-filled slot, and a failed render is
 * simply skipped.
 */
export function useAutoFigures(
  figures: PendingFigure[],
  enabled: boolean,
  filled: Record<string, ScreenshotAsset> | undefined,
  onFill: (slotKey: string, asset: ScreenshotAsset) => void
): void {
  const filledRef = useRef(filled);
  filledRef.current = filled;

  // Restart only when the set of figures actually changes, not on every
  // parent re-render (`figures` is rebuilt each time).
  const signature = figures.map((f) => f.slotKey).join("|");

  useEffect(() => {
    if (!enabled || figures.length === 0) return;
    let cancelled = false;
    (async () => {
      for (const figure of figures) {
        if (cancelled) return;
        if (filledRef.current?.[figure.slotKey]) continue;
        const asset = await renderSpecToPng(figure.spec);
        if (!cancelled && asset) onFill(figure.slotKey, asset);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, enabled, onFill]);
}
