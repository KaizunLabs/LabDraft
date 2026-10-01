"use client";

import HeroProductCard from "@/components/HeroProductCard";
import {
  CodeStudioIllustration,
  GeneralIllustration,
  ProgrammingIllustration
} from "@/components/HeroCardIllustrations";
import {
  CodeStudio as IconTerminalWindow,
  GeneralLab as IconFlask,
  ProgrammingLab as IconCodeBrackets
} from "@/lib/icons";
import Eyebrow from "@/components/ui/Eyebrow";
import ButtonLink from "@/components/ui/ButtonLink";
import DraftingDocument from "@/components/ui/DraftingDocument";

/**
 * The fold, matching the home reference: eyebrow, oversized headline, subcopy,
 * one primary and one secondary action, and the drafting document preview on
 * the right. The three product cards stay below it.
 *
 * Reveal is RevealOnScroll, the same IntersectionObserver treatment every
 * other section on this page uses. The bespoke scroll choreography that used
 * to live here — scroll-proportional opacity written per frame, a brand clone
 * flying into the navbar, a staggered `hero-exit` departure — is gone: it was
 * a landing-page-only effect with no counterpart anywhere else in the app, and
 * it outlived the navbar it was flying into.
 */
export default function HomeHero() {
  return (
    <section className="relative px-4 pb-16 pt-10 sm:px-8 md:pb-20 md:pt-14 lg:px-10">
      <div className="relative z-[1] mx-auto w-full max-w-6xl">
        {/* ── Fold: copy left, drafting preview right ─────────────── */}
        <div className="grid items-center gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.92fr)] lg:gap-16">
          <div className="min-w-0">
            <Eyebrow>Lab manual generator</Eyebrow>

            <h1
              className="mt-6 font-display text-ldDisplay font-extrabold text-ld-text [text-wrap:pretty]"
            >
              The whole practical.
              <br />
              <span className="text-ld-muted">Not just the answer.</span>
            </h1>

            <p
              className="mt-7 max-w-[43ch] text-ldLead text-ld-text2 [text-wrap:pretty]"
            >
              One aim goes in. Theory, algorithm, code, output and a submission-ready PDF come
              out — numbered, sectioned, and branded with your institution.
            </p>

            <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-4">
              <ButtonLink
                variant="primary"
                href="/practical"
              >
                Draft a practical
              </ButtonLink>
              <ButtonLink
                variant="secondary"
                href="/dashboard/practicals"
              >
                See a finished manual
              </ButtonLink>
            </div>

            <p
              className="mt-7 font-mono text-ld11 tracking-ldEyebrow text-ld-rdFaint"
            >
              Free to start · No card · 20+ languages
            </p>
          </div>

          {/* The document drafting itself — the reference's centrepiece.
              Hidden below lg: at that width it would push the actions off the
              fold, and it is illustrative rather than informational. */}
          <div className="hidden min-w-0 lg:block">
<DraftingDocument />
          </div>
        </div>

        {/* ── The three products ──────────────────────────────────── */}
        <div className="mt-16 grid grid-cols-1 gap-5 sm:grid-cols-2 md:mt-20 lg:grid-cols-3">
          <HeroProductCard
            href="/practical?type=programming"
            icon={<IconCodeBrackets className="h-5 w-5" />}
            illustration={<ProgrammingIllustration />}
            title="Engineering Lab Manual"
            description="Aim to theory, algorithm, code and output — formatted and ready."
            cta="Generate now"
          />
          <HeroProductCard
            href="/practical?type=general"
            accent="rust"
            icon={<IconFlask className="h-5 w-5" />}
            illustration={<GeneralIllustration />}
            title="General Practical"
            description="Science and engineering labs beyond code — procedures and results."
            cta="Generate now"
          />
          <HeroProductCard
            href="/code-studio"
            accent="cyan"
            icon={<IconTerminalWindow className="h-5 w-5" />}
            illustration={<CodeStudioIllustration />}
            title="Code Studio"
            description="Simulate output or generate code in Python, C++, Java and more."
            cta="Open studio"
          />
        </div>
      </div>
    </section>
  );
}
