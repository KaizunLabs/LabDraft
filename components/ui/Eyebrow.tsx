import type { ReactNode } from "react";

/**
 * The small uppercase mono label that sits above a heading or section.
 *
 * One of the two things carrying the redesign's typographic identity (the
 * other being the display face), so it is a primitive rather than a class
 * repeated per page. Before this, the same treatment was written by hand as
 * `.section-kicker` on some pages and ad-hoc `text-[10px] uppercase
 * tracking-[0.12em]` on others, which drifted in size and tracking.
 *
 * Renders a <p> by default. Pass `as="span"` when it sits inside a heading or
 * another block-level element that cannot legally contain a <p>.
 */
export default function Eyebrow({
  children,
  as: Tag = "p",
  tone = "muted",
  className = ""
}: {
  children: ReactNode;
  as?: "p" | "span" | "div";
  /** `accent` is for the one eyebrow on a screen that marks live state. */
  tone?: "muted" | "accent";
  className?: string;
}) {
  const toneClass = tone === "accent" ? "text-ld-accent" : "text-ld-rdLabel";

  return (
    <Tag
      className={`font-mono text-ld10 uppercase tracking-ldEyebrow ${toneClass} ${className}`}
    >
      {children}
    </Tag>
  );
}
