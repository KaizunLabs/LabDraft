"use client";

import { type MouseEvent } from "react";
import RevealOnScroll from "@/components/RevealOnScroll";
import Eyebrow from "@/components/ui/Eyebrow";
import ButtonLink from "@/components/ui/ButtonLink";
import HomeHero from "@/components/HomeHero";
import { HomeScrollProvider, useHomeScroll } from "@/components/HomeScrollContext";
import StatsSection from "@/components/StatsSection";
import TechMarquee from "@/components/TechMarquee";
import TrustSection from "@/components/TrustSection";
import WordmarkBlueprint from "@/components/WordmarkBlueprint";

function HomePageInner() {
  const { runNavTransition } = useHomeScroll();

  const handleNavClick = (href: string, e: MouseEvent) => {
    e.preventDefault();
    runNavTransition(href);
  };

  return (
    <div className="page-fade-in relative min-h-screen bg-ld-bg text-ld-text">
      
      <HomeHero onNavClick={handleNavClick} />

      <WordmarkBlueprint />

      <TrustSection />

      <section className="mx-auto max-w-6xl px-6 py-16 md:py-24">
        <RevealOnScroll>
          <Eyebrow>Features</Eyebrow>
          <h2 className="mt-3 max-w-3xl font-display text-ldTitle font-bold text-ld-text">
            Everything you need.
          </h2>
        </RevealOnScroll>

        <div className="mt-12 grid gap-6 md:grid-cols-3">
          {[
            {
              title: "Programming Lab Generator",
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
          ].map((card, i) => (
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

      <StatsSection />
      <TechMarquee />

      <RevealOnScroll>
        <section className="relative overflow-hidden border-y border-ld-border bg-ld-surface">
          <div className="relative z-[1] mx-auto max-w-4xl px-6 py-20 md:py-28">
            <Eyebrow>Ready</Eyebrow>
            <h2 className="mt-3 max-w-2xl font-display text-ldTitle font-bold text-ld-text [text-wrap:balance]">
              Ready to never write a practical manually again?
            </h2>
            <div className="mt-9">
              <ButtonLink
                variant="primary"
                href="/practical"
                onClick={(e) => handleNavClick("/practical", e)}
              >
                Get started free
              </ButtonLink>
            </div>
          </div>
        </section>
      </RevealOnScroll>
    </div>
  );
}

export default function HomePageContent() {
  return (
    <HomeScrollProvider>
      <HomePageInner />
    </HomeScrollProvider>
  );
}
