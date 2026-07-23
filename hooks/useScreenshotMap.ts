"use client";

import { useCallback, useRef, useState } from "react";
import type { ScreenshotAsset } from "@/lib/screenshots";

type Source = "auto" | "user";

/**
 * Owns the per-manual screenshot slot map (keyed by
 * lib/screenshots.ts's screenshotSlotKey, `${practicalNumber}:${stepIndex}`)
 * shared by the single and bulk practical hooks. Tracks whether each slot was
 * auto-generated (the html2canvas tool-skin render) or user-attached, so:
 *   - a user upload always wins and is never overwritten by auto-render;
 *   - turning the "Auto-generate" toggle off strips only the auto slots,
 *     leaving user uploads intact;
 *   - the same effective map feeds both the on-screen preview and the
 *     PDF/DOCX exports.
 */
export function useScreenshotMap() {
  const [screenshots, setScreenshots] = useState<Record<string, ScreenshotAsset>>({});
  const [autoScreenshots, setAutoState] = useState(true);
  /** "Include Code & Output Screenshots" — the export-level switch. ON (the
   *  default) is today's behavior. OFF suppresses figures everywhere: no
   *  auto-render, no on-screen slots, and no dashed placeholders in the PDF/
   *  DOCX, leaving Code and Output as plain text. Distinct from
   *  `autoScreenshots`, which only governs whether a slot is FILLED
   *  automatically vs left for the student to attach. */
  const [includeScreenshots, setIncludeScreenshots] = useState(true);
  const sourcesRef = useRef<Record<string, Source>>({});

  const attachScreenshot = useCallback((slotKey: string, asset: ScreenshotAsset) => {
    sourcesRef.current[slotKey] = "user";
    setScreenshots((prev) => ({ ...prev, [slotKey]: asset }));
  }, []);

  /** Auto-render result — never overwrites a user upload for the same slot. */
  const autoAttachScreenshot = useCallback((slotKey: string, asset: ScreenshotAsset) => {
    if (sourcesRef.current[slotKey] === "user") return;
    sourcesRef.current[slotKey] = "auto";
    setScreenshots((prev) => ({ ...prev, [slotKey]: asset }));
  }, []);

  const removeScreenshot = useCallback((slotKey: string) => {
    delete sourcesRef.current[slotKey];
    setScreenshots((prev) => {
      if (!(slotKey in prev)) return prev;
      const next = { ...prev };
      delete next[slotKey];
      return next;
    });
  }, []);

  const setAutoScreenshots = useCallback((enabled: boolean) => {
    setAutoState(enabled);
    if (!enabled) {
      // Strip auto-rendered slots so the export/preview fall back to the
      // placeholder; user uploads are kept.
      setScreenshots((prev) => {
        const next: Record<string, ScreenshotAsset> = {};
        for (const [key, asset] of Object.entries(prev)) {
          if (sourcesRef.current[key] === "user") next[key] = asset;
          else delete sourcesRef.current[key];
        }
        return next;
      });
    }
  }, []);

  const resetScreenshots = useCallback(() => {
    sourcesRef.current = {};
    setScreenshots({});
    setAutoState(true);
  }, []);

  return {
    screenshots,
    includeScreenshots,
    setIncludeScreenshots,
    autoScreenshots,
    setAutoScreenshots,
    attachScreenshot,
    autoAttachScreenshot,
    removeScreenshot,
    resetScreenshots
  };
}
