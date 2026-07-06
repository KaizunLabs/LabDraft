"use client";

import Link from "next/link";
import { type MouseEvent } from "react";
import LabDraftLogo from "@/components/LabDraftLogo";
import { useHomeScroll } from "@/components/HomeScrollContext";

type Props = {
  onNavClick?: (href: string, e: React.MouseEvent) => void;
};

export default function HomeHero({ onNavClick }: Props) {
  const { heroBrandVisible, heroDetailsVisible } = useHomeScroll();

  return (
    <section className="relative flex min-h-[100dvh] flex-col justify-center overflow-hidden px-6 pb-24 pt-8 md:pb-32">
      <div
        className="pointer-events-none absolute -left-[200px] -top-[100px] h-[600px] w-[600px] rounded-full blur-[80px]"
        style={{
          background: "radial-gradient(circle, rgba(197,201,208,0.04) 0%, transparent 70%)"
        }}
        aria-hidden
      />
      <div
        className="pointer-events-none absolute bottom-0 -right-[100px] h-[400px] w-[400px] rounded-full blur-[60px]"
        style={{
          background: "radial-gradient(circle, rgba(222,140,123,0.03) 0%, transparent 70%)"
        }}
        aria-hidden
      />

      <div className="relative z-[1] mx-auto w-full max-w-5xl">
        <div className="flex flex-col items-start gap-8 lg:flex-row lg:items-center lg:gap-12">
          <div
            data-hero-brand-logo
            className="animate-float-logo shrink-0 transition-opacity duration-300"
            style={{ opacity: heroBrandVisible ? 1 : 0 }}
          >
            <LabDraftLogo
              className="site-logo h-[120px] w-auto object-contain opacity-90"
              width={120}
              height={120}
              priority
              alt=""
            />
          </div>
          <div className="min-w-0 flex-1">
            <p className="section-kicker">— GET STARTED</p>
            <h1 className="hero-reveal-1 max-w-4xl">
              <span
                data-hero-brand-title
                className="block font-black leading-[1.05] tracking-[-0.04em] [text-wrap:balance] text-[clamp(52px,8vw,96px)] transition-opacity duration-300"
                style={{
                  opacity: heroBrandVisible ? 1 : 0,
                  background: "linear-gradient(135deg, #ffffff 0%, #c5c9d0 100%)",
                  WebkitBackgroundClip: "text",
                  WebkitTextFillColor: "transparent",
                  backgroundClip: "text"
                }}
              >
                LabDraft
              </span>
              <span
                data-hero-tagline
                className="mt-2 block font-bold leading-[1.15] tracking-normal text-[#8b9099] transition-all duration-300 [text-wrap:balance] text-[clamp(34px,5.2vw,62px)]"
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
        </div>
      </div>
    </section>
  );
}
