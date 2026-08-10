"use client";

import { useEffect, useRef } from "react";
import type { ScreenshotSpec, TerminalOs } from "@/lib/ai-types";
import { withTerminalOs } from "@/lib/screenshots/spec";
import ScreenshotSlot from "@/components/ScreenshotSlot";
import type { ScreenshotAsset } from "@/lib/screenshots";
import { renderSpecToPng } from "@/lib/screenshots/render";

export type FigureItem = {
  slotKey: string;
  caption: string;
  spec: ScreenshotSpec;
};

type Props = {
  items: FigureItem[];
  screenshots?: Record<string, ScreenshotAsset>;
  autoScreenshots?: boolean;
  onAttach?: (slotKey: string, asset: ScreenshotAsset) => void;
  onRemove?: (slotKey: string) => void;
  onAutoFill?: (slotKey: string, asset: ScreenshotAsset) => void;
  terminalOs?: TerminalOs;
};

/**
 * Renders the section-anchored figures for one section: each one auto-fills
 * from its spec (the same html2canvas skin pipeline the terminal steps use)
 * and then behaves exactly like a step's screenshot slot — replaceable with a
 * real capture, or removable.
 *
 * Shared by the programming ResultSections and the General Lab's
 * GeneralResultSections so both generators get identical figure behavior from
 * one implementation; only the slot keys and figure sources differ.
 */
export default function GeneratedFigures({
  items,
  screenshots,
  autoScreenshots = true,
  onAttach,
  onRemove,
  onAutoFill,
  terminalOs
}: Props) {
  // Read the live map inside the async loop without re-triggering the effect
  // on every fill — same pattern (and same reason) as the steps loop.
  const screenshotsRef = useRef(screenshots);
  screenshotsRef.current = screenshots;

  // Only the identity of the figures should restart the render loop, not the
  // parent's re-renders: `items` is rebuilt on each render, so key off a
  // stable signature of what actually needs rendering.
  const signature = items.map((i) => i.slotKey).join("|");

  useEffect(() => {
    if (!autoScreenshots || !onAutoFill || items.length === 0) return;
    let cancelled = false;
    (async () => {
      for (const item of items) {
        if (cancelled) return;
        if (screenshotsRef.current?.[item.slotKey]) continue;
        const spec = withTerminalOs(item.spec, terminalOs);
        const asset = await renderSpecToPng(spec);
        if (!cancelled && asset) onAutoFill(item.slotKey, asset);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, autoScreenshots, onAutoFill, terminalOs]);

  if (items.length === 0) return null;

  return (
    <div className="mt-3 space-y-2">
      {items.map((item) => (
        <ScreenshotSlot
          key={item.slotKey}
          hint={item.caption}
          asset={screenshots?.[item.slotKey]}
          onAttach={(asset) => onAttach?.(item.slotKey, asset)}
          onRemove={() => onRemove?.(item.slotKey)}
        />
      ))}
    </div>
  );
}
