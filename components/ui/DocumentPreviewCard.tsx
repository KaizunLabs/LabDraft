import type { ReactNode } from "react";

import Eyebrow from "@/components/ui/Eyebrow";

/**
 * The cream document-preview card.
 *
 * Paper stays paper in BOTH themes. This previews a printed PDF, and a PDF is
 * not dark in dark mode — so it uses the --ld-rd-paper-* tokens, which are
 * deliberately absolute rather than theme-flipped (see globals.css).
 *
 * Server Component. Skeleton bars are plain divs at fixed widths, so an empty
 * preview costs no JavaScript and no layout thrash.
 *
 * Empty state is the default state, not a fallback: before generation there
 * genuinely is no document, and the skeleton communicates the SHAPE of what is
 * coming. Widths are uneven on purpose so the block reads as prose rather than
 * as a progress bar.
 */
export type PreviewSection = {
  label: string;
  /** Rendered content. When absent, `skeleton` widths are drawn instead. */
  body?: ReactNode;
  /** Skeleton line widths, e.g. ["92%", "68%"]. */
  skeleton?: string[];
};

export default function DocumentPreviewCard({
  title,
  meta,
  sections,
  status,
  className = ""
}: {
  /** The document heading — usually the aim. */
  title?: string;
  /** Header line above the title, e.g. "CS-301 · Practical 4". */
  meta?: string;
  sections: readonly PreviewSection[];
  /** Live state shown top-right, e.g. "Drafting" / "Ready". */
  status?: string;
  className?: string;
}) {
  return (
    <div className={`min-w-0 ${className}`}>
      {status && (
        <div className="mb-3 flex items-center justify-between">
          <Eyebrow tone="accent" className="inline-flex items-center gap-2">
            {status}
          </Eyebrow>
        </div>
      )}

      <div className="overflow-hidden rounded-ldMd bg-ld-paper p-6 shadow-ldSoft sm:p-8">
        {meta && (
          <p className="font-mono text-ld10 uppercase tracking-ldEyebrow text-ld-paperMuted">
            {meta}
          </p>
        )}

        {title ? (
          <h3 className="mt-2 font-display text-xl font-bold leading-snug text-ld-paperInk">
            {title}
          </h3>
        ) : (
          // No aim yet — a wide bar stands in for the heading so the card does
          // not change height once one is typed.
          <div className="mt-3 h-5 w-3/4 rounded-ldXs bg-ld-paperSkeleton" />
        )}

        <div className="mt-5 border-t border-ld-paperRule/15 pt-5">
          {sections.map((section, i) => (
            <section key={section.label} className={i > 0 ? "mt-5" : ""}>
              <h4 className="font-mono text-ld10 uppercase tracking-ldEyebrow text-ld-paperLabel">
                {section.label}
              </h4>

              {section.body ? (
                <div className="mt-2 text-ld13 leading-relaxed text-ld-paperBody">
                  {section.body}
                </div>
              ) : (
                <div className="mt-2.5 space-y-1.5" aria-hidden="true">
                  {(section.skeleton ?? ["94%", "72%"]).map((width, j) => (
                    <div
                      key={j}
                      style={{ width }}
                      className="h-2 rounded-ldXs bg-ld-paperSkeleton"
                    />
                  ))}
                </div>
              )}
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
