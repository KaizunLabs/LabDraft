"use client";

import Link from "next/link";
import HeroLogoMark from "@/components/HeroLogoMark";
import { useHomeScroll } from "@/components/HomeScrollContext";

type Props = {
  onNavClick?: (href: string, e: React.MouseEvent) => void;
};

export default function HomeHero({ onNavClick }: Props) {
  const { heroBrandVisible, heroDetailsVisible } = useHomeScroll();

  return (
    <section className="relative flex min-h-[100dvh] flex-col justify-center overflow-hidden px-6 pb-24 pt-8 md:pb-32">
      <div className="relative z-[1] mx-auto w-full max-w-5xl">
        <div className="flex w-full justify-center lg:hidden">
          <HeroLogoMark size={104} className="mb-2" />
        </div>
        <div className="flex flex-col items-start gap-8 lg:flex-row lg:items-center lg:justify-between lg:gap-12">
          <div className="min-w-0 flex-1">
            <p className="section-kicker">— GET STARTED</p>
            <h1 className="hero-reveal-1 max-w-4xl">
              <span
                data-hero-brand-title
                className="block font-display font-extrabold leading-[1.05] tracking-[-0.03em] text-ld-text [text-wrap:balance] text-[clamp(52px,8vw,96px)] transition-opacity duration-300"
                style={{ opacity: heroBrandVisible ? 1 : 0 }}
              >
                LabDraft
              </span>
              <span
                data-hero-tagline
                className="mt-2 block font-display font-semibold leading-[1.15] tracking-[-0.01em] text-ld-text2 transition-all duration-300 [text-wrap:balance] text-[clamp(30px,4.6vw,54px)]"
                style={{
                  opacity: heroDetailsVisible ? 1 : 0,
                  transform: heroDetailsVisible ? "translateY(0)" : "translateY(-20px)",
                  transitionDelay: heroDetailsVisible ? "0ms" : "100ms"
                }}
              >
                Your Lab Manual. Drafted Instantly.
              </span>
            </h1>
            <p
              data-hero-subtext
              className="hero-reveal-2 mt-8 max-w-xl text-lg leading-[1.7] text-ld-text2 transition-opacity duration-[250ms] md:text-[18px]"
              style={{ opacity: heroDetailsVisible ? 1 : 0 }}
            >
              Stop wasting hours writing practicals. LabDraft generates theory, code, and output —
              ready to submit.
            </p>
            <div
              data-hero-cta
              className="hero-reveal-3 mt-12 flex flex-col gap-4 transition-opacity duration-[250ms] sm:flex-row sm:items-center"
              style={{ opacity: heroDetailsVisible ? 1 : 0 }}
            >
              <Link
                href="/practical"
                className="btn-ld-primary px-8 py-4 text-base"
                onClick={(e) => onNavClick?.("/practical", e)}
              >
                Generate Practical →
              </Link>
              <Link
                href="/code-studio"
                className="btn-ld-ghost px-8 py-4 text-base"
                onClick={(e) => onNavClick?.("/code-studio", e)}
              >
                Try Code Studio
              </Link>
            </div>
          </div>
          <div
            className="hero-reveal-1 hidden shrink-0 lg:flex"
            style={{ opacity: heroBrandVisible ? 1 : 0, transition: "opacity 300ms" }}
          >
            <HeroLogoMark size={260} />
          </div>
        </div>
      </div>
    </section>
  );
}
