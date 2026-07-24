"use client";

import Link from "next/link";
import { type MouseEvent } from "react";
import RevealOnScroll from "@/components/RevealOnScroll";
import HomeHero from "@/components/HomeHero";
import { HomeScrollProvider, useHomeScroll } from "@/components/HomeScrollContext";
import PageBackground from "@/components/PageBackground";
import MainNavbar from "@/components/MainNavbar";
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
      <PageBackground variant="home" />
      <MainNavbar homeMode onNavLinkClick={handleNavClick} />
      <HomeHero onNavClick={handleNavClick} />

      <WordmarkBlueprint />

      <TrustSection />

      <section className="mx-auto max-w-6xl px-6 py-16 md:py-24">
        <RevealOnScroll>
          <p className="section-kicker">— FEATURES</p>
          <h2 className="mt-2 max-w-3xl text-[clamp(2.5rem,4vw,3.5rem)] font-bold tracking-[-0.02em] text-ld-text">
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
              <article className="card-ld group h-full p-8">
                <h3 className="text-xl font-bold tracking-[-0.02em] text-ld-text">{card.title}</h3>
                <p className="mt-4 text-base leading-[1.7] text-ld-text2">{card.body}</p>
              </article>
            </RevealOnScroll>
          ))}
        </div>
      </section>

      <StatsSection />
      <TechMarquee />

      <RevealOnScroll>
        <section className="section-glass-ld home-cta-glass relative overflow-hidden">
          <div className="relative z-[1] mx-auto max-w-4xl px-6 py-20 text-center md:py-28">
            <p className="section-kicker">— READY</p>
            <h2 className="mt-4 font-bold leading-tight tracking-[-0.02em] text-ld-text [text-wrap:balance] text-[clamp(1.75rem,4vw,2.75rem)]">
              Ready to never write a practical manually again?
            </h2>
            <div className="mt-10 flex justify-center">
              <Link
                href="/practical"
                className="btn-ld-primary px-10 py-4 text-base"
                onClick={(e) => handleNavClick("/practical", e)}
              >
                Get Started Free →
              </Link>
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
