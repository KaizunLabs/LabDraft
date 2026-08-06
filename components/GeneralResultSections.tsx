"use client";

import GeneratedFigures, { type FigureItem } from "@/components/GeneratedFigures";
import type { GeneralPracticalResult } from "@/lib/general-practical";
import { figureSlotKey, type ScreenshotAsset } from "@/lib/screenshots";

/** Step-like/tabular sections read better in mono, matching how the
 *  programming ResultSections treats Algorithm/Output. */
const MONO_TITLE_RE = /procedure|steps|algorithm|observation|calculation|formula|commands|queries/i;

type Props = {
  result: GeneralPracticalResult;
  /** Keys the figure slots (lib/screenshots.ts's figureSlotKey) so a bulk
   *  batch's practicals never collide. */
  practicalNumber?: number;
  screenshots?: Record<string, ScreenshotAsset>;
  autoScreenshots?: boolean;
  onAttachScreenshot?: (slotKey: string, asset: ScreenshotAsset) => void;
  onRemoveScreenshot?: (slotKey: string) => void;
  onAutoFillScreenshot?: (slotKey: string, asset: ScreenshotAsset) => void;
  onToggleAutoScreenshots?: (enabled: boolean) => void;
};

/**
 * Renders a General Practical result: an ordered, AI-chosen list of sections.
 * Same card styling as the programming ResultSections — only the source of
 * the section list differs (dynamic array vs fixed fields).
 *
 * Sections the model attached a figure to (an observation table or a labelled
 * diagram) render it through the shared GeneratedFigures pipeline, so a
 * science practical gets the same auto-render / replace / remove behavior a
 * terminal practical's screenshots have always had.
 */
export default function GeneralResultSections({
  result,
  practicalNumber = 1,
  screenshots,
  autoScreenshots = true,
  onAttachScreenshot,
  onRemoveScreenshot,
  onAutoFillScreenshot,
  onToggleAutoScreenshots
}: Props) {
  const hasFigures = result.sections.some((s) => s.figure);

  return (
    <div className="grid gap-4">
      {hasFigures && onToggleAutoScreenshots ? (
        <label className="flex cursor-pointer items-center justify-end gap-2 text-xs text-ld-text2">
          <input
            type="checkbox"
            checked={autoScreenshots}
            onChange={(e) => onToggleAutoScreenshots(e.target.checked)}
            className="h-3.5 w-3.5 accent-[rgb(var(--ld-accent))]"
          />
          Auto-generate figures
        </label>
      ) : null}

      {result.sections.map((section, i) => {
        // Keyed by section index: a general practical's figure belongs to its
        // section, so the index is the stable identity.
        const items: FigureItem[] = section.figure
          ? [
              {
                slotKey: figureSlotKey(practicalNumber, i),
                caption: section.figure.caption,
                spec: section.figure.spec
              }
            ]
          : [];

        return (
          <section
            key={`${section.title}-${i}`}
            className="card-ld card-ld-static lab-result-card hover:!translate-y-0 !p-5 min-w-0"
          >
            {/* `min-w-0` on the card because it is a grid item, whose automatic
                minimum size is its min-content width; `break-words` on the
                title so an unbreakable one is wrapped rather than pushed
                through the border. Same containment fix as ResultSections. */}
            <h2 className="tag-label break-words text-ld-accent">{section.title}</h2>
            <div className="mt-3 min-w-0 text-base leading-relaxed text-ld-text">
              {MONO_TITLE_RE.test(section.title) ? (
                <div className="whitespace-pre-wrap break-words font-mono text-[13px] leading-relaxed text-ld-text2">
                  {section.content}
                </div>
              ) : (
                <p className="whitespace-pre-wrap break-words">{section.content}</p>
              )}
              <GeneratedFigures
                items={items}
                screenshots={screenshots}
                autoScreenshots={autoScreenshots}
                onAttach={onAttachScreenshot}
                onRemove={onRemoveScreenshot}
                onAutoFill={onAutoFillScreenshot}
              />
            </div>
          </section>
        );
      })}
    </div>
  );
}
