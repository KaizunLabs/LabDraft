"use client";

import RevealOnScroll from "@/components/RevealOnScroll";
import Eyebrow from "@/components/ui/Eyebrow";
import ButtonLink from "@/components/ui/ButtonLink";
import HomeHero from "@/components/HomeHero";

/**
 * The landing page, deliberately short.
 *
 * It used to run to roughly six and a half screens: hero, an oversized
 * LABDRAFT watermark, a trusted-by list of universities, a "Everything you
 * need" feature restatement, a by-the-numbers block, a technologies marquee,
 * and only then the closing call to action. A visitor had to scroll a long
 * way to learn anything the hero had not already told them.
 *
 * What remains is the shortest path from arriving to starting: the fold (with
 * the three product cards inside HomeHero), and one closing action. Everything
 * else moved to /about, which is where a reader who actually wants the longer
 * story goes — see app/about/page.tsx.
 *
 * The "Everything you need" block moved too, though it was not part of the
 * watermark/trust/stats/marquee group. It restated the same three products the
 * hero cards already link to, one screen further down, so on a page this short
 * it was pure duplication. On /about it earns its place as the "what it does"
 * beat of the narrative.
 */
export default function HomePageContent() {
  return (
    <div className="page-fade-in relative min-h-screen bg-ld-bg text-ld-text">
      <RevealOnScroll>
        <HomeHero />
      </RevealOnScroll>

      <RevealOnScroll>
        <section className="relative overflow-hidden border-y border-ld-border bg-ld-surface">
          <div className="relative z-[1] mx-auto max-w-4xl px-6 py-20 md:py-28">
            <Eyebrow>Ready</Eyebrow>
            <h2 className="mt-3 max-w-2xl font-display text-ldTitle font-bold text-ld-text [text-wrap:balance]">
              Ready to never write a practical manually again?
            </h2>
            <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-4">
              <ButtonLink variant="primary" href="/practical" prefetch={false}>
                Get started free
              </ButtonLink>
              {/* The way through to everything the landing page no longer
                  carries, for the reader who wants it. */}
              <ButtonLink variant="secondary" href="/about" prefetch={false}>
                How it works
              </ButtonLink>
            </div>
          </div>
        </section>
      </RevealOnScroll>
    </div>
  );
}
