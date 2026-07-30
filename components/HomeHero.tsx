"use client";

import HeroLogoMark from "@/components/HeroLogoMark";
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
import { useHomeScroll } from "@/components/HomeScrollContext";
import Eyebrow from "@/components/ui/Eyebrow";
import { ButtonLink } from "@/components/ui/Button";
import DocumentPreviewCard from "@/components/ui/DocumentPreviewCard";

type Props = {
  onNavClick?: (href: string, e: React.MouseEvent) => void;
};

/**
 * The fold, matching the home reference: eyebrow, oversized headline, subcopy,
 * one primary and one secondary action, and the drafting document preview on
 * the right. The three product cards stay below it.
 *
 * Three DOM contracts must survive any restyling here — they are behaviour,
 * not decoration:
 *
 *   [data-hero-fade]        HomeScrollContext writes opacity/transform onto
 *                           these directly in proportion to scroll, with no
 *                           React render per frame.
 *   [data-hero-fade-brand]  the same, for brand elements.
 *   [data-hero-brand-logo]  the FLIP source — a clone flies from here into the
 *                           sidebar's [data-nav-brand-logo] on navigation away.
 *
 * `hero-exit` drives the click-nav departure (staggered fade in globals.css).
 */
export default function HomeHero({ onNavClick }: Props) {
  const { heroExiting } = useHomeScroll();

  return (
    <section
      className={`relative px-6 pb-16 pt-10 sm:px-10 md:pb-20 md:pt-14 ${
        heroExiting ? "hero-exit" : ""
      }`}
    >
      <div className="relative z-[1] mx-auto w-full max-w-6xl">
        {/* ── Fold: copy left, drafting preview right ─────────────── */}
        <div className="grid items-center gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.92fr)] lg:gap-16">
          <div className="min-w-0">
            <div className="flex items-center gap-3">
              {/* The logo is the FLIP source. The reference's hero carries no
                  wordmark, so the brand reads from the mark alone. */}
              <span
                data-hero-brand-logo
                data-hero-fade-brand
                className="inline-flex shrink-0 lg:hidden"
              >
                <HeroLogoMark size={40} />
              </span>
              <span data-hero-fade>
                <Eyebrow as="span">Lab manual generator</Eyebrow>
              </span>
            </div>

            <h1
              data-hero-fade
              className="mt-6 font-display text-ldDisplay font-extrabold text-ld-text [text-wrap:pretty]"
            >
              The whole practical.
              <br />
              <span className="text-ld-muted">Not just the answer.</span>
            </h1>

            <p
              data-hero-fade
              className="mt-7 max-w-[43ch] text-ldLead text-ld-text2 [text-wrap:pretty]"
            >
              One aim goes in. Theory, algorithm, code, output and a submission-ready PDF come
              out — numbered, sectioned, and branded with your institution.
            </p>

            <div data-hero-fade className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-4">
              <ButtonLink
                variant="primary"
                href="/practical"
                onClick={(e) => onNavClick?.("/practical", e)}
              >
                Draft a practical
              </ButtonLink>
              <ButtonLink
                variant="secondary"
                href="/changelog"
                onClick={(e) => onNavClick?.("/changelog", e)}
              >
                See a finished manual
              </ButtonLink>
            </div>

            <p
              data-hero-fade
              className="mt-7 font-mono text-ld11 tracking-ldEyebrow text-ld-rdFaint"
            >
              Free to start · No card · 20+ languages
            </p>
          </div>

          {/* The document drafting itself — the reference's centrepiece.
              Hidden below lg: at that width it would push the actions off the
              fold, and it is illustrative rather than informational. */}
          <div data-hero-fade className="hidden min-w-0 lg:block">
            <DocumentPreviewCard
              status="Drafting"
              meta="CS-301 · Practical 04"
              title="Implement a binary search tree and traverse it in-order."
              sections={[
                { label: "Aim", skeleton: ["92%", "68%"] },
                { label: "Theory", skeleton: ["97%", "100%", "88%", "54%"] },
                { label: "Algorithm", skeleton: ["74%", "81%", "63%"] },
                { label: "Code", skeleton: ["58%", "86%", "71%", "44%"] }
              ]}
            />
          </div>
        </div>

        {/* ── The three products ──────────────────────────────────── */}
        <div data-hero-fade className="mt-16 grid grid-cols-1 gap-5 sm:grid-cols-3 md:mt-20">
          <HeroProductCard
            href="/practical?type=programming"
            onNavClick={onNavClick}
            icon={<IconCodeBrackets className="h-5 w-5" />}
            illustration={<ProgrammingIllustration />}
            title="Programming Lab"
            description="Aim to theory, algorithm, code and output — formatted and ready."
            cta="Generate now"
          />
          <HeroProductCard
            href="/practical?type=general"
            onNavClick={onNavClick}
            accent="rust"
            icon={<IconFlask className="h-5 w-5" />}
            illustration={<GeneralIllustration />}
            title="General Practical"
            description="Science and engineering labs beyond code — procedures and results."
            cta="Generate now"
          />
          <HeroProductCard
            href="/code-studio"
            onNavClick={onNavClick}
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
