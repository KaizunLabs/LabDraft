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
      // Strip auto-rendered slots while keeping user uploads. Exporters omit
      // an unfilled slot entirely; the interactive preview can still offer
      // that slot as the place where the student attaches a replacement.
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

  /**
   * Drops only the AUTO-rendered slots, keeping user uploads and leaving the
   * auto toggle on, so the render loop refills them from the current spec.
   *
   * Needed because the loop skips any slot that is already filled: without
   * this, changing something that alters how a figure is DRAWN (the Mac /
   * Windows terminal style) would leave the previous render in place, and the
   * exported PDF would disagree with the control the user just moved.
   */
  const refreshAutoScreenshots = useCallback(() => {
    setScreenshots((prev) => {
      const next: Record<string, ScreenshotAsset> = {};
      for (const [key, asset] of Object.entries(prev)) {
        if (sourcesRef.current[key] === "user") next[key] = asset;
        else delete sourcesRef.current[key];
      }
      return next;
    });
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
    refreshAutoScreenshots,
    resetScreenshots
  };
}
