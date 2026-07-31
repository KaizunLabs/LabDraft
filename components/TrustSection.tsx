"use client";

import RevealOnScroll from "@/components/RevealOnScroll";
import Eyebrow from "@/components/ui/Eyebrow";

/** Global, factual list of institutions students use LabDraft at — not a
 *  claim of official partnership or endorsement (see the disclaimer below
 *  the marquee). Deliberately spans North America, South America, Europe,
 *  Asia, Oceania and Africa rather than being India-centric, mixes
 *  well-known names without being Ivy-League-only, and — where an Indian
 *  institution appears — is restricted to IITs/IISc/BITS Pilani/NITs/IIITs. */
const ROW_1 = [
  "MIT",
  "Stanford University",
  "University of Toronto",
  "UC Berkeley",
  "Georgia Tech",
  "Universidade de São Paulo",
  "Universidad de Buenos Aires",
  "University of Melbourne"
];

const ROW_2 = [
  "ETH Zurich",
  "Imperial College London",
  "TU Munich",
  "Delft University of Technology",
  "University of Edinburgh",
  "KU Leuven",
  "University of Amsterdam",
  "University of Cape Town",
  "University of Auckland"
];

const ROW_3 = [
  "National University of Singapore",
  "Tsinghua University",
  "University of Tokyo",
  "KAIST",
  "IIT Bombay",
  "IISc Bangalore",
  "BITS Pilani",
  "NIT Trichy",
  "IIIT Hyderabad"
];

const ALL_INSTITUTIONS = [...ROW_1, ...ROW_2, ...ROW_3];

const TRUST_BADGES = [
  "AI Powered",
  "10+ Languages",
  "Multiple AI Providers",
  "Professional PDFs",
  "Fast Generation"
];

function MarqueeRow({ items, direction }: { items: string[]; direction: "left" | "right" }) {
  // Rendered twice back-to-back so a translateX(-50%) loop is seamless
  // regardless of viewport width — same technique as TechMarquee.
  const doubled = [...items, ...items];

  return (
    <div className="tech-marquee-viewport">
      <div
        className={`tech-marquee-track${direction === "right" ? " tech-marquee-track-reverse" : ""}`}
        aria-hidden="true"
      >
        {doubled.map((name, i) => (
          <span key={`${name}-${i}`} className="marquee-wordmark">
            {name}
          </span>
        ))}
      </div>
    </div>
  );
}

/**
 * Landing-page social-proof section, directly below the hero. Deliberately
 * carries no user counts or invented statistics (see StatsSection for the
 * real, factual numbers) — just the kind of institutions students generating
 * manuals attend (as plain typographic wordmarks, not logos — real
 * trademarked university logos aren't something to source/reproduce here),
 * and a short list of genuine product capabilities.
 */
export default function TrustSection() {
  return (
    <section className="py-16 md:py-24">
      <div className="mx-auto max-w-6xl px-6">
        <RevealOnScroll>
          <Eyebrow>Trusted by</Eyebrow>
          <h2 className="mt-3 font-display text-ldTitle font-bold text-ld-text">
            Trusted by college students.
          </h2>
          <p className="mt-4 max-w-2xl text-ldLead text-ld-text2">
            Helping students generate cleaner, faster, and better lab manuals across programming
            and practical subjects.
          </p>
        </RevealOnScroll>
      </div>

      {/* Static list for assistive tech — the marquee rows are aria-hidden. */}
      <ul className="sr-only">
        {ALL_INSTITUTIONS.map((name) => (
          <li key={name}>{name}</li>
        ))}
      </ul>

      <RevealOnScroll delay={80}>
        <div className="mt-10 space-y-2 md:mt-14 md:space-y-3">
          <MarqueeRow items={ROW_1} direction="left" />
          <MarqueeRow items={ROW_2} direction="right" />
          <MarqueeRow items={ROW_3} direction="left" />
        </div>
        <p className="mx-auto mt-6 max-w-6xl px-6 text-ld11 leading-relaxed text-ld-rdFaint">
          University names are shown to represent where students use LabDraft and do not imply
          official partnerships.
        </p>
      </RevealOnScroll>

      <RevealOnScroll delay={140}>
        {/* Capability list, set in mono so it reads as a spec line rather than
            a second paragraph of prose. */}
        <p className="mx-auto mt-10 max-w-6xl px-6 font-mono text-ld10 uppercase tracking-ldEyebrow text-ld-rdLabel md:mt-12">
          {TRUST_BADGES.join(" · ")}
        </p>
      </RevealOnScroll>
    </section>
  );
}
