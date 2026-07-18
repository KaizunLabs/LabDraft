"use client";

import type { GeneralPracticalResult } from "@/lib/general-practical";

/** Step-like/tabular sections read better in mono, matching how the
 *  programming ResultSections treats Algorithm/Output. */
const MONO_TITLE_RE = /procedure|steps|algorithm|observation|calculation|formula|commands|queries/i;

/**
 * Renders a General Practical result: an ordered, AI-chosen list of sections.
 * Same card styling as the programming ResultSections — only the source of
 * the section list differs (dynamic array vs fixed fields).
 */
export default function GeneralResultSections({ result }: { result: GeneralPracticalResult }) {
  return (
    <div className="grid gap-4">
      {result.sections.map((section, i) => (
        <section
          key={`${section.title}-${i}`}
          className="card-ld card-ld-static hover:!translate-y-0 !p-5 shadow-[inset_3px_0_0_0_rgb(var(--ld-accent))]"
        >
          <h2 className="tag-label text-ld-accent">{section.title}</h2>
          <div className="mt-3 text-base leading-relaxed text-ld-text">
            {MONO_TITLE_RE.test(section.title) ? (
              <div className="whitespace-pre-wrap break-words font-mono text-[13px] leading-relaxed text-ld-text2">
                {section.content}
              </div>
            ) : (
              <p className="whitespace-pre-wrap break-words">{section.content}</p>
            )}
          </div>
        </section>
      ))}
    </div>
  );
}
