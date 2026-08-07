"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

import Eyebrow from "@/components/ui/Eyebrow";

/**
 * "How to use LabDraft" — a five-step animated walkthrough.
 *
 * Built from plain DOM and CSS keyframes (see the `.tut-*` block in
 * globals.css), not an animation library and not screenshots. Screenshots of a
 * UI this young would be stale within a release and would need re-capturing in
 * two themes; these scenes are drawn from the same tokens as the real controls,
 * so they follow the theme and never go out of date.
 *
 * Motion language is the one already established in the product: the text
 * reveals use the same right-origin shutter as the hero's DraftingDocument, and
 * the sections use the same RevealOnScroll-style entrance as every other block.
 * Everything animated is a transform or an opacity, so the whole thing stays on
 * the compositor.
 *
 * Each step plays when it scrolls into view, and the whole sequence can be
 * replayed. Replay works by remounting the scenes under a new `runId` key,
 * which is the one reliable way to restart a CSS animation — toggling a class
 * can be coalesced into a single frame and never retrigger.
 *
 * prefers-reduced-motion is handled in CSS: every scene is pinned to its
 * FINISHED state (fields filled, options chosen, document assembled) and the
 * click targets carry visible labels, so the walkthrough still reads as a
 * sequence of screens rather than going blank. The prose below each step
 * carries the actual instruction regardless of motion, which is also what makes
 * this page worth anything to a search engine.
 */

type Step = {
  id: string;
  title: string;
  body: string;
  scene: ReactNode;
};

/** The pointer that moves to each click target. */
function Cursor({ variant }: { variant: string }) {
  return (
    <span className={`tut-cursor tut-cursor-${variant}`} aria-hidden>
      <svg viewBox="0 0 12 18" width="15" height="22" fill="none">
        <path
          d="M1 1L1 14.2L4.6 11L7.2 16.6L9.6 15.4L7.1 10L11.4 9.4Z"
          fill="rgb(var(--ld-text))"
          stroke="rgb(var(--ld-bg))"
          strokeWidth="1.1"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}

/** A label that is only shown when motion is off, naming the thing the cursor
 *  would have clicked. Keeps the static fallback comprehensible. */
function ClickLabel({ children }: { children: ReactNode }) {
  return <span className="tut-clicklabel">{children}</span>;
}

const STEPS: Step[] = [
  {
    id: "choose",
    title: "Pick a lab type",
    body: "Open the generator and choose the kind of practical you are writing — an Engineering Lab Manual for anything with code, or a General Practical for physics, chemistry and other non-programming subjects. Then choose whether you are generating a single practical or a whole semester in bulk.",
    scene: (
      <div className="tut-scene">
        <div className="tut-row">
          <div className="tut-card tut-card-pick">
            <span className="tut-card-icon" aria-hidden />
            <span className="tut-card-title">Engineering Lab Manual</span>
            <ClickLabel>Click</ClickLabel>
          </div>
          <div className="tut-card">
            <span className="tut-card-icon" aria-hidden />
            <span className="tut-card-title">General Practical</span>
          </div>
        </div>
        <Cursor variant="pick" />
      </div>
    )
  },
  {
    id: "describe",
    title: "Enter your subject and aim",
    body: "Type the subject the practical belongs to and its practical number, then describe the aim in one line — the same sentence your lab manual would print at the top. That single line is what the whole document is generated from.",
    scene: (
      <div className="tut-scene">
        <div className="tut-field">
          <span className="tut-field-label">Subject</span>
          <span className="tut-field-value">
            Data Structures
            <span className="tut-shutter tut-shutter-a" aria-hidden />
          </span>
        </div>
        <div className="tut-field">
          <span className="tut-field-label">Aim</span>
          <span className="tut-field-value">
            Implement a binary search tree and traverse it in-order
            <span className="tut-shutter tut-shutter-b" aria-hidden />
          </span>
        </div>
        <span className="tut-caret" aria-hidden />
      </div>
    )
  },
  {
    id: "options",
    title: "Choose sections and options",
    body: "Pick the language or technology stack, and tick the sections you actually need — aim, theory, algorithm, code, output, conclusion. Everything you leave off is never generated, so the manual matches what your department asks for.",
    scene: (
      <div className="tut-scene">
        <div className="tut-chips">
          {["Aim", "Theory", "Algorithm", "Code", "Output"].map((c, i) => (
            <span key={c} className={`tut-chip tut-chip-${i + 1}`}>
              {c}
            </span>
          ))}
        </div>
        <div className="tut-lang">
          <span className="tut-lang-label">Language</span>
          <span className="tut-lang-value">Python</span>
        </div>
      </div>
    )
  },
  {
    id: "generate",
    title: "Click Generate",
    body: "LabDraft writes the practical section by section and shows you which stage it is on. The bar deliberately waits at the stage that is genuinely still running rather than pretending to advance — when it completes, the document is actually finished.",
    scene: (
      <div className="tut-scene tut-scene-center">
        <div className="tut-btn">
          Generate
          <ClickLabel>Click</ClickLabel>
        </div>
        <div className="tut-stages">
          <div className="tut-stage tut-stage-1">
            <span className="tut-stage-dot" aria-hidden />
            <span className="tut-stage-name">Generating Theory</span>
          </div>
          <div className="tut-stage tut-stage-2">
            <span className="tut-stage-dot" aria-hidden />
            <span className="tut-stage-name">Generating Code</span>
          </div>
          <div className="tut-track" aria-hidden>
            <span className="tut-track-fill" />
          </div>
        </div>
        <Cursor variant="gen" />
      </div>
    )
  },
  {
    id: "export",
    title: "Export your PDF",
    body: "Review the finished practical, add your institution's branding and roll number once, and download it as a PDF or Word file. In bulk mode every practical you generated is combined into a single, numbered lab manual.",
    scene: (
      <div className="tut-scene tut-scene-center">
        <div className="tut-doc">
          <span className="tut-doc-line tut-doc-line-1" />
          <span className="tut-doc-line tut-doc-line-2" />
          <span className="tut-doc-line tut-doc-line-3" />
          <span className="tut-doc-line tut-doc-line-4" />
          <span className="tut-doc-line tut-doc-line-5" />
        </div>
        <div className="tut-pill">
          <svg viewBox="0 0 14 14" width="12" height="12" fill="none" aria-hidden>
            <path
              d="M7 1v8m0 0L4 6m3 3l3-3M2 12h10"
              stroke="currentColor"
              strokeWidth="1.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          practical_04.pdf
        </div>
      </div>
    )
  }
];

export default function HowToUse() {
  const [active, setActive] = useState<Set<number>>(() => new Set());
  const [runId, setRunId] = useState(0);
  const itemRefs = useRef<(HTMLLIElement | null)[]>([]);

  // Play each step as it scrolls in. Re-created on replay so that steps
  // already on screen are re-reported and play again.
  useEffect(() => {
    const nodes = itemRefs.current.filter(Boolean) as HTMLLIElement[];
    if (nodes.length === 0) return;

    // No IntersectionObserver (or an old engine): show everything played
    // rather than leaving the section blank.
    if (typeof IntersectionObserver === "undefined") {
      setActive(new Set(STEPS.map((_, i) => i)));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const index = Number((entry.target as HTMLElement).dataset.index);
          setActive((prev) => (prev.has(index) ? prev : new Set(prev).add(index)));
          // A step only needs to play once per run.
          observer.unobserve(entry.target);
        }
      },
      // A low threshold on purpose: a step card is taller than a short mobile
      // viewport once the browser chrome is accounted for, and a 0.4 threshold
      // there could never be met, leaving the step permanently unplayed.
      { threshold: 0.25, rootMargin: "0px 0px -8% 0px" }
    );

    for (const node of nodes) observer.observe(node);
    return () => observer.disconnect();
  }, [runId]);

  const replay = useCallback(() => {
    setActive(new Set());
    setRunId((r) => r + 1);
  }, []);

  return (
    <section className="mx-auto max-w-6xl px-6 py-16 md:py-20">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Eyebrow>How to use</Eyebrow>
          <h2 className="mt-3 max-w-3xl font-display text-ldTitle font-bold text-ld-text">
            From one line to a finished manual.
          </h2>
          <p className="mt-4 max-w-[58ch] text-ld13 leading-relaxed text-ld-text2">
            Five steps, about a minute end to end.
          </p>
        </div>
        <button
          type="button"
          onClick={replay}
          className="shrink-0 rounded-ldXs border border-ld-border px-3 py-1.5 text-ld12 font-medium text-ld-text2 transition-colors hover:border-ld-borderFocus hover:text-ld-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ld-accent"
        >
          Replay
        </button>
      </div>

      <ol className="mt-12 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {STEPS.map((step, i) => (
          <li
            key={step.id}
            data-index={i}
            data-active={active.has(i) ? "true" : "false"}
            ref={(el) => {
              itemRefs.current[i] = el;
            }}
            className="tut-step min-w-0 rounded-ldMd border border-ld-border bg-ld-surface p-5"
          >
            {/* Remounting on replay is what restarts the CSS animations. */}
            <div key={`${step.id}-${runId}`}>{step.scene}</div>

            <p className="mt-5 font-mono text-ld10 uppercase tracking-ldEyebrow text-ld-rdLabel">
              Step {i + 1}
            </p>
            <h3 className="mt-1.5 text-ld15 font-medium tracking-[-0.01em] text-ld-text">
              {step.title}
            </h3>
            <p className="mt-2 text-ld13 leading-relaxed text-ld-text2">{step.body}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
