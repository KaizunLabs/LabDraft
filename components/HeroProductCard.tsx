"use client";

import Link from "next/link";
import { useEffect, useRef, type MouseEvent, type ReactNode } from "react";

type Props = {
  href: string;
  onNavClick?: (href: string, e: MouseEvent) => void;
  /** Omit for the site-default copper accent (Programming Lab). */
  accent?: "rust" | "cyan";
  icon: ReactNode;
  illustration: ReactNode;
  title: string;
  description: string;
  cta: string;
};

/**
 * Card-scoped parallax: identical loop shape to PageBackground.tsx's
 * pointer-parallax, re-scoped to local coordinates (the stage's own rect,
 * not window.innerWidth/innerHeight) so each card reacts to the cursor
 * independently. Writes translate3d to every [data-depth] layer inside the
 * stage, plus --lx/--ly custom properties the lighting-shift layer reads.
 * One rAF loop per card, only running while that card is actively settling
 * toward a target (idles the instant it catches up).
 */
function useCardStageParallax(cardRef: React.RefObject<HTMLElement>, stageRef: React.RefObject<HTMLElement>) {
  useEffect(() => {
    const card = cardRef.current;
    const stage = stageRef.current;
    if (!card || !stage) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (window.matchMedia("(pointer: coarse)").matches) return;

    let targetX = 0;
    let targetY = 0;
    let curX = 0;
    let curY = 0;
    let raf = 0;
    let running = false;

    const layers = () => Array.from(stage.querySelectorAll<HTMLElement>("[data-depth]"));

    const tick = () => {
      curX += (targetX - curX) * 0.08;
      curY += (targetY - curY) * 0.08;
      for (const el of layers()) {
        const depth = Number(el.dataset.depth);
        el.style.transform = `translate3d(${(curX * depth).toFixed(1)}px, ${(curY * depth).toFixed(1)}px, 0)`;
      }
      stage.style.setProperty("--lx", `${(50 + curX * 60).toFixed(1)}%`);
      stage.style.setProperty("--ly", `${(50 + curY * 60).toFixed(1)}%`);
      if (Math.abs(targetX - curX) + Math.abs(targetY - curY) > 0.001) {
        raf = requestAnimationFrame(tick);
      } else {
        running = false;
      }
    };

    const start = () => {
      if (!running) {
        running = true;
        raf = requestAnimationFrame(tick);
      }
    };

    const onMove = (e: PointerEvent) => {
      const r = stage.getBoundingClientRect();
      targetX = Math.min(0.5, Math.max(-0.5, (e.clientX - r.left) / r.width - 0.5));
      targetY = Math.min(0.5, Math.max(-0.5, (e.clientY - r.top) / r.height - 0.5));
      start();
    };
    const onLeave = () => {
      targetX = 0;
      targetY = 0;
      start();
    };

    card.addEventListener("pointermove", onMove, { passive: true });
    card.addEventListener("pointerleave", onLeave, { passive: true });
    return () => {
      card.removeEventListener("pointermove", onMove);
      card.removeEventListener("pointerleave", onLeave);
      cancelAnimationFrame(raf);
    };
  }, [cardRef, stageRef]);
}

/**
 * One of the three homepage hero cards (Programming Lab / General Practical
 * / Code Studio) — an illustrated product showcase rather than a plain
 * icon+text button. Built on the existing `.card-ld card-ld-static` surface
 * — same border/radius/shadow as every other card in the app — with
 * `card-ld-static` deliberately keeping the shared lift/scale hover off, so
 * only the illustration stage reacts (parallax, particles, lighting-shift;
 * see HeroCardIllustrations.tsx and the "Interactive hero cards" rules in
 * globals.css). `data-accent` scopes that reaction's color the same way
 * General Practical/Code Studio's own pages already do — no new tokens.
 */
export default function HeroProductCard({
  href,
  onNavClick,
  accent,
  icon,
  illustration,
  title,
  description,
  cta
}: Props) {
  const cardRef = useRef<HTMLAnchorElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  useCardStageParallax(cardRef, stageRef);

  return (
    <Link
      ref={cardRef}
      href={href}
      data-accent={accent}
      onClick={(e) => onNavClick?.(href, e)}
      className="hero-product-card group flex flex-col overflow-hidden rounded-ldMd border border-ld-border bg-ld-surface text-left no-underline transition-colors hover:border-ld-accent"
    >
      {/* 16:9 rather than 4:3 (v1.0.6): the taller stage was what pushed the
          cards' call to action below the fold — 4:3 cost ~63px of height per
          card, which is most of the overflow on a 1366×768 laptop. The
          illustrations are viewBox SVGs, so they simply scale to the new
          stage (see the preserveAspectRatio note in HeroCardIllustrations). */}
      {/* `min-h-0` matters: as a column flex item this box's automatic
          minimum size would be the illustration SVG's intrinsic height,
          which silently overrides the aspect ratio. */}
      <div
        ref={stageRef}
        className="hero-card-stage relative aspect-[16/9] min-h-0 w-full overflow-hidden border-b border-ld-border"
      >
        <div className="hero-card-light" aria-hidden />
        {illustration}
      </div>

      <div className="flex flex-1 flex-col gap-3.5 p-5">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="lab-mode-badge shrink-0">{icon}</span>
            <h3 className="text-ld15 font-medium tracking-[-0.01em] text-ld-text">{title}</h3>
          </div>
          <p className="mt-2 text-ld12 leading-relaxed text-ld-text2">{description}</p>
        </div>

        <span className="mt-auto inline-flex items-center gap-1.5 font-mono text-ld10 uppercase tracking-ldEyebrow text-ld-accent">
          {cta}
          <span
            aria-hidden
            className="inline-block transition-transform duration-200 group-hover:translate-x-1 group-focus-visible:translate-x-1"
          >
            →
          </span>
        </span>
      </div>
    </Link>
  );
}
