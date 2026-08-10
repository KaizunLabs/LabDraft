import type { Metadata } from "next";

import HowToUse from "@/components/about/HowToUse";
import RevealOnScroll from "@/components/RevealOnScroll";
import StatsSection from "@/components/StatsSection";
import TechMarquee from "@/components/TechMarquee";
import TrustSection from "@/components/TrustSection";
import WordmarkBlueprint from "@/components/WordmarkBlueprint";
import ButtonLink from "@/components/ui/ButtonLink";
import Eyebrow from "@/components/ui/Eyebrow";
import { SITE_NAME } from "@/lib/site-config";

/**
 * The longer story, moved off the landing page when that was cut to the fold.
 *
 * Server Component, so the metadata below is real page metadata rather than
 * something a client boundary would swallow. The sections are the SAME
 * components the landing page used — nothing here is a rebuild — reordered
 * into a narrative rather than the arbitrary stack they sat in before:
 *
 *   what it is  ->  what it does  ->  how to use it  ->  by the numbers
 *   ->  what it supports  ->  who uses it  ->  signature
 *
 * The tutorial sits high, directly after "what it does", because it is the
 * thing a first-time visitor actually needs and the thing search traffic
 * arrives for.
 */
export const metadata: Metadata = {
  title: "About & How to Use",
  description: `What ${SITE_NAME} is, who it is for, and a step-by-step walkthrough of generating a complete lab manual — from picking a lab type to exporting your PDF.`,
  alternates: { canonical: "/about" },
  openGraph: {
    title: `About & How to Use ${SITE_NAME}`,
    description: `A step-by-step walkthrough of generating a complete lab practical with ${SITE_NAME}, from aim to submission-ready PDF.`,
    url: "/about",
    type: "article"
  }
};

/** Restated from the landing page, where it duplicated the hero's own product
 *  cards. Here it is the "what it does" beat, before the walkthrough. */
const PRODUCTS = [
  {
    title: "Engineering Lab Manual Generator",
    body: "Input your aim. Get theory, algorithm, code and output — formatted and ready. Bulk-generate a whole semester into one PDF."
  },
  {
    title: "General Practical Generator",
    body: "Science and engineering labs beyond code — procedures, observations, and results for any subject."
  },
  {
    title: "Code Studio",
    body: "Simulate output or generate code in Python, C++, Java, Terminal and more."
  }
];

export default function AboutPage() {
  return (
    <div className="page-fade-in relative min-h-screen bg-ld-bg text-ld-text">
      {/* ── What it is ─────────────────────────────────────────────── */}
      <section className="mx-auto max-w-6xl px-6 pb-4 pt-12 md:pt-16">
        <RevealOnScroll>
          <Eyebrow>About</Eyebrow>
          <h1 className="mt-3 max-w-3xl font-display text-ldTitle font-bold text-ld-text [text-wrap:balance]">
            The lab manual, written the way it is meant to be submitted.
          </h1>
          <div className="mt-6 max-w-[62ch] space-y-4 text-ldLead text-ld-text2 [text-wrap:pretty]">
            <p>
              {SITE_NAME} turns a single line — your aim — into the whole practical. Not just a
              code snippet or a paragraph of theory, but the complete document: aim, theory,
              algorithm, code, expected output and conclusion, numbered and sectioned the way
              your department expects it.
            </p>
            <p>
              It is built for engineering and science students who spend more time formatting a
              manual than understanding the experiment behind it. Pick your lab type, describe
              what the practical is meant to achieve, and export a submission-ready PDF or Word
              document with your institution&apos;s branding on every page.
            </p>
          </div>
          <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-4">
            <ButtonLink variant="primary" href="/practical">
              Draft a practical
            </ButtonLink>
            <ButtonLink variant="secondary" href="/code-studio">
              Open Code Studio
            </ButtonLink>
          </div>
        </RevealOnScroll>
      </section>

      {/* ── What it does ───────────────────────────────────────────── */}
      <section className="mx-auto max-w-6xl px-6 py-16 md:py-20">
        <RevealOnScroll>
          <Eyebrow>Features</Eyebrow>
          <h2 className="mt-3 max-w-3xl font-display text-ldTitle font-bold text-ld-text">
            Everything you need.
          </h2>
        </RevealOnScroll>

        <div className="mt-12 grid gap-6 md:grid-cols-3">
          {PRODUCTS.map((card, i) => (
            <RevealOnScroll key={card.title} delay={i * 80}>
              <article className="group h-full rounded-ldMd border border-ld-border bg-ld-surface p-7 transition-colors hover:border-ld-accent">
                <h3 className="text-ld15 font-medium tracking-[-0.01em] text-ld-text">
                  {card.title}
                </h3>
                <p className="mt-3 text-ld13 leading-relaxed text-ld-text2">{card.body}</p>
              </article>
            </RevealOnScroll>
          ))}
        </div>
      </section>

      {/* ── How to use it ──────────────────────────────────────────── */}
      <HowToUse />

      {/* ── The moved sections, in narrative order ─────────────────── */}
      <StatsSection />
      <TechMarquee />
      <TrustSection />

      {/* ── Built by Kaizun Labs ───────────────────────────────────── */}
      <section className="mx-auto max-w-6xl px-6 py-16 md:py-20">
        <RevealOnScroll>
          <Eyebrow>Team</Eyebrow>
          <h2 className="mt-3 max-w-3xl font-display text-ldTitle font-bold text-ld-text">
            Built by Kaizun Labs
          </h2>
          <div className="mt-6 max-w-[62ch] space-y-4 text-ldLead text-ld-text2 [text-wrap:pretty]">
            <p>
              LabDraft is built by a small team of three B.Tech students who wanted to solve a
              problem we experienced ourselves — making practical work simpler, faster, and less
              frustrating for students.
            </p>
            <p>
              Kaizun Labs is our way of turning everyday student pain points into useful products that
              make the work a little easier.
            </p>
          </div>
        </RevealOnScroll>
      </section>

      {/* Closing signature, which is what this decorative block was always
          doing — it simply reads better as an ending than as a mid-page
          interruption between the hero and the trust list. */}
      <WordmarkBlueprint />
    </div>
  );
}
