"use client";

import { useEffect, useRef, useState } from "react";
import type { ScreenshotSpec } from "@/lib/ai-types";
import type { ScreenshotAsset } from "@/lib/screenshots";
import { renderSpecToPng } from "@/lib/screenshots/render";

export type PendingFigure = { slotKey: string; spec: ScreenshotSpec };
export type AutoFigureRenderState = {
  ready: boolean;
  rendering: boolean;
  failedSlotKeys: string[];
};

/**
 * Headless counterpart of GeneratedFigures' auto-render effect, for flows
 * that export without ever showing the practical on screen — the General Lab
 * bulk form goes straight from "generated" to "download", so without this its
 * figures would otherwise be absent from PDF/DOCX exports.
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
): AutoFigureRenderState {
  const filledRef = useRef(filled);
  filledRef.current = filled;
  const [rendering, setRendering] = useState(false);
  const [settledSignature, setSettledSignature] = useState("");
  const [failedSlotKeys, setFailedSlotKeys] = useState<string[]>([]);

  // Restart only when the set of figures actually changes, not on every
  // parent re-render (`figures` is rebuilt each time). Include the spec so an
  // OS/code/environment change re-renders a stable slot key.
  const signature = figures
    .map((figure) => `${figure.slotKey}:${JSON.stringify(figure.spec)}`)
    .join("|");
  const allFilled = figures.every((figure) => Boolean(filled?.[figure.slotKey]));

  useEffect(() => {
    if (!enabled || figures.length === 0 || allFilled) {
      setRendering(false);
      setFailedSlotKeys([]);
      setSettledSignature(signature);
      return;
    }
    let cancelled = false;
    setRendering(true);
    setFailedSlotKeys([]);
    (async () => {
      const failed: string[] = [];
      for (const figure of figures) {
        if (cancelled) return;
        if (filledRef.current?.[figure.slotKey]) continue;
        const asset = await renderSpecToPng(figure.spec);
        if (!cancelled && asset) onFill(figure.slotKey, asset);
        else if (!cancelled) failed.push(figure.slotKey);
      }
      if (!cancelled) {
        setFailedSlotKeys(failed);
        setSettledSignature(signature);
        setRendering(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, enabled, onFill, allFilled]);

  return {
    ready: !enabled || figures.length === 0 || allFilled || settledSignature === signature,
    rendering,
    failedSlotKeys
  };
}
