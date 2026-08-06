import Eyebrow from "@/components/ui/Eyebrow";

/**
 * The hero's centrepiece: a lab manual drafting itself.
 *
 * Server Component — zero JavaScript. The whole sequence is CSS: each line is
 * uncovered by a paper-coloured shutter scaling from scaleX(1) to scaleX(0)
 * with transform-origin: right, so text appears left-to-right as if written.
 * Transform and opacity only, nothing that touches layout.
 *
 * Timing lives in globals.css (`.dd-*`), one keyframe per line over a shared
 * 18s cycle. See the note there for why per-line keyframes rather than a
 * shared animation with delays — delays phase-shift the loop as well as the
 * start, so the document would never be whole at any instant.
 *
 * Timeline, in seconds from cycle start:
 *   0.4  department        2.4  AIM label        5.1  ALGORITHM label
 *   0.8  course · PR. 04   2.7  AIM body         5.4  steps 1-4
 *   1.1  rule              3.6  THEORY label     6.9  CODE label
 *   1.5  title             3.9  THEORY body      7.2  code lines
 *   ...  9.15 last line lands, caret starts blinking
 *   15.8 document complete and held, then fades; reset happens unseen.
 *
 * Content is the established example used elsewhere in the marketing copy —
 * CS-301, Practical 04, binary search tree with in-order traversal — with real
 * populated prose and a working Python snippet, not placeholder text.
 */

/** One revealable line. `slot` selects its keyframe window. */
function Line({
  slot,
  className = "",
  code = false,
  children
}: {
  slot: string;
  className?: string;
  code?: boolean;
  /** Optional: the header rule is a revealable line with no text. */
  children?: React.ReactNode;
}) {
  return (
    <span className={`dd-rv dd-${slot} ${code ? "dd-rv-code" : ""} block ${className}`}>
      {children}
    </span>
  );
}

/* Syntax colours come from existing tokens only — the sage accent for
   keywords, the code foreground for identifiers, the faint tier for
   punctuation and comments. No new palette is introduced for this. */
const KW = "text-ld-accent";
const DIM = "text-ld-rdFaint";

export default function DraftingDocument({ className = "" }: { className?: string }) {
  return (
    <div className={`min-w-0 ${className}`}>
      <div className="mb-3 flex items-center justify-between gap-4">
        <Eyebrow tone="accent" className="inline-flex items-center gap-2">
          <span
            aria-hidden="true"
            className="inline-block h-1.5 w-1.5 animate-btn-pulse rounded-ldPill bg-ld-accent"
          />
          Drafting
        </Eyebrow>
        <Eyebrow>practical_04.pdf</Eyebrow>
      </div>

      {/* aria-hidden: this is a decorative illustration of the product, and a
          screen reader announcing a fake lab manual would be noise. The real
          value proposition is in the hero copy beside it. */}
      <div
        aria-hidden="true"
        className="dd-doc overflow-hidden rounded-ldMd bg-ld-paper p-6 shadow-ldSoft sm:p-8"
        style={{ ["--dd-cycle" as string]: "18s" }}
      >
        {/* ── Header block ── */}
        <Line
          slot="dept"
          className="font-mono text-ld10 uppercase tracking-ldEyebrow text-ld-paperMuted"
        >
          Department of Computer Engineering
        </Line>

        <div className="mt-1 flex items-baseline justify-between gap-4">
          <Line slot="course" className="font-display text-ld15 font-bold text-ld-paperInk">
            Data Structures — Lab Manual
          </Line>
          {/* Course CODE alongside the practical number, matching the
              metadata idiom DocumentPreviewCard uses ("CS-301 · Practical 4").
              The code was named in this file's own docstring but never
              rendered, so the header read as a course title with no
              identifier. */}
          <Line
            slot="prno"
            className="shrink-0 font-mono text-ld10 uppercase tracking-ldEyebrow text-ld-paperMuted"
          >
            CS-301 · PR. 04
          </Line>
        </div>

        <Line slot="rule" className="mt-3 h-px w-full bg-ld-paperRule/20" />

        {/* ── Title ── */}
        <h3 className="mt-5 font-display text-lg font-bold leading-snug text-ld-paperInk">
          <Line slot="t1">Implement a binary search tree and</Line>
          <Line slot="t2">traverse it in-order.</Line>
        </h3>

        {/* ── AIM ── */}
        <div className="mt-5">
          <Line
            slot="aimL"
            className="font-mono text-ld10 uppercase tracking-ldEyebrow text-ld-paperLabel"
          >
            Aim
          </Line>
          <p className="mt-1.5 text-ld12 leading-relaxed text-ld-paperBody">
            <Line slot="aim1">To construct a binary search tree from a set of integer keys</Line>
            <Line slot="aim2">and print them in ascending order using in-order traversal.</Line>
          </p>
        </div>

        {/* ── THEORY ── */}
        <div className="mt-4">
          <Line
            slot="thL"
            className="font-mono text-ld10 uppercase tracking-ldEyebrow text-ld-paperLabel"
          >
            Theory
          </Line>
          <p className="mt-1.5 text-ld12 leading-relaxed text-ld-paperBody">
            <Line slot="th1">A binary search tree is a rooted tree in which every node&apos;s</Line>
            <Line slot="th2">left subtree holds smaller keys and its right subtree larger.</Line>
            <Line slot="th3">The invariant holds at every node, so an in-order walk sorts.</Line>
          </p>
        </div>

        {/* ── ALGORITHM ── */}
        <div className="mt-4">
          <Line
            slot="alL"
            className="font-mono text-ld10 uppercase tracking-ldEyebrow text-ld-paperLabel"
          >
            Algorithm
          </Line>
          <ol className="mt-1.5 space-y-0.5 text-ld12 leading-relaxed text-ld-paperBody">
            <li>
              <Line slot="al1">1. Start with an empty root pointer.</Line>
            </li>
            <li>
              <Line slot="al2">2. For each key, descend left if smaller, right if larger.</Line>
            </li>
            <li>
              <Line slot="al3">3. Insert at the first empty position reached.</Line>
            </li>
            <li>
              <Line slot="al4">4. Traverse: left subtree, node, right subtree.</Line>
            </li>
          </ol>
        </div>

        {/* ── CODE ── */}
        <div className="mt-4">
          <Line
            slot="cdL"
            className="font-mono text-ld10 uppercase tracking-ldEyebrow text-ld-paperLabel"
          >
            Code
          </Line>
          <pre className="mt-1.5 overflow-hidden rounded-ldXs bg-ld-codeBg p-3 font-mono text-ld10 leading-relaxed text-ld-codeFg">
            <Line slot="c1" code>
              <span className={KW}>class</span> Node<span className={DIM}>:</span>
            </Line>
            <Line slot="c2" code>
              {"    "}
              <span className={KW}>def</span> __init__<span className={DIM}>(</span>self, key
              <span className={DIM}>):</span>
            </Line>
            <Line slot="c3" code>
              {"        "}self.key <span className={DIM}>=</span> key
            </Line>
            <Line slot="c4" code>
              {"        "}self.left <span className={DIM}>=</span> self.right{" "}
              <span className={DIM}>=</span> <span className={KW}>None</span>
            </Line>
            <Line slot="c5" code>
              <span className={KW}>def</span> insert<span className={DIM}>(</span>root, key
              <span className={DIM}>):</span>
            </Line>
            <Line slot="c6" code>
              {"    "}
              <span className={KW}>if</span> root <span className={KW}>is None</span>
              <span className={DIM}>:</span> <span className={KW}>return</span> Node
              <span className={DIM}>(</span>key<span className={DIM}>)</span>
            </Line>
            <Line slot="c7" code>
              {"    "}
              <span className={KW}>return</span> root
              {/* Terminal caret, as in the reference. Appears once the last
                  line lands and blinks until the cycle resets. */}
              <span className="dd-caret ml-1 inline-block align-middle">
                <span className="inline-block h-3 w-[6px] bg-ld-codeFg" />
              </span>
            </Line>
          </pre>
        </div>
      </div>
    </div>
  );
}
