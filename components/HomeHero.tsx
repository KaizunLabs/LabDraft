"use client";

import HeroLogoMark from "@/components/HeroLogoMark";
import HeroProductCard from "@/components/HeroProductCard";
import {
  CodeStudioIllustration,
  GeneralIllustration,
  ProgrammingIllustration
} from "@/components/HeroCardIllustrations";
import { IconCodeBrackets, IconFlask, IconTerminalWindow } from "@/components/PracticalIcons";
import { useHomeScroll } from "@/components/HomeScrollContext";

type Props = {
  onNavClick?: (href: string, e: React.MouseEvent) => void;
};

/**
 * Hero fade choreography lives in HomeScrollContext, which writes
 * opacity/transform directly onto the [data-hero-fade] /
 * [data-hero-fade-brand] elements in proportion to scroll — no React
 * involvement per frame. The `hero-exit` class drives the click-nav
 * departure (staggered fade defined in globals.css).
 */
export default function HomeHero({ onNavClick }: Props) {
  const { heroExiting } = useHomeScroll();

  return (
    <section
      className={`relative flex min-h-[100dvh] flex-col justify-center overflow-hidden px-6 pb-24 pt-8 md:pb-32 ${
        heroExiting ? "hero-exit" : ""
      }`}
    >
      <div className="relative z-[1] mx-auto w-full max-w-5xl">
        <div className="flex w-full justify-center lg:hidden">
          <span data-hero-fade-brand className="mb-2 inline-flex">
            <HeroLogoMark size={104} />
          </span>
        </div>
        <div className="flex flex-col items-start gap-8 lg:flex-row lg:items-center lg:justify-between lg:gap-12">
          <div className="min-w-0 flex-1">
            <p data-hero-fade className="section-kicker">
              — GET STARTED
            </p>
            <h1 className="hero-reveal-1 max-w-4xl">
              <span
                data-hero-brand-title
                data-hero-fade-brand
                className="block font-display font-extrabold leading-[1.05] tracking-[-0.03em] text-ld-text [text-wrap:balance] text-[clamp(52px,8vw,96px)]"
              >
                LabDraft
              </span>
              <span
                data-hero-fade
                className="mt-2 block font-display font-semibold leading-[1.15] tracking-[-0.01em] text-ld-text2 [text-wrap:balance] text-[clamp(30px,4.6vw,54px)]"
              >
                Your Lab Manual. Drafted Instantly.
              </span>
            </h1>
            <p
              data-hero-fade
              className="hero-reveal-2 mt-8 max-w-xl text-lg leading-[1.7] text-ld-text2 md:text-[18px]"
            >
              Stop wasting hours writing practicals. LabDraft drafts theory, procedures, code, and
              results for programming and science labs alike — ready to submit.
            </p>
          </div>
          <div data-hero-brand-logo data-hero-fade-brand className="hero-reveal-1 hidden shrink-0 lg:flex">
            <HeroLogoMark size={260} />
          </div>
        </div>

        <div data-hero-fade className="hero-reveal-3 mt-12 grid grid-cols-1 gap-5 sm:grid-cols-3">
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
