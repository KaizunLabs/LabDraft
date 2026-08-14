"use client";

import { useEffect, useRef } from "react";

export type PageBackgroundVariant =
  | "home"
  | "code-studio"
  | "practical-welcome"
  | "practical-bulk-method"
  | "practical-bulk-form"
  | "practical-single";

/**
 * `variant` is optional so the shell can mount one shared backdrop for every
 * route. It used to be required, which is part of why this was never hoisted
 * into a layout: there was no "default look" to fall back to, so nine routes
 * simply had no texture at all.
 */
type Props = { variant?: PageBackgroundVariant };

/** Crosshair-in-circle registration mark, as used on technical drawings. */
function RegistrationMark({ className }: { className: string }) {
  return (
    <svg
      width="26"
      height="26"
      viewBox="0 0 26 26"
      fill="none"
      className={`absolute ${className}`}
      aria-hidden
    >
      <path d="M13 0v26M0 13h26" stroke="currentColor" strokeWidth="1" />
      <circle cx="13" cy="13" r="6" stroke="currentColor" strokeWidth="1" fill="none" />
    </svg>
  );
}

/**
 * "Engineering paper" backdrop: three soft theme-aware gradient glows that
 * drift slowly and lean toward the pointer, under a faint drafting grid that
 * fades out at the fold. Pointer parallax is transform-only (no re-renders)
 * and disabled when the user prefers reduced motion.
 */
export default function PageBackground({ variant = "home" }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (window.matchMedia("(pointer: coarse)").matches) return;

    const layers = Array.from(wrap.querySelectorAll<HTMLElement>("[data-depth]"));
    let targetX = 0;
    let targetY = 0;
    let curX = 0;
    let curY = 0;
    let raf = 0;
    let running = false;

    const tick = () => {
      curX += (targetX - curX) * 0.05;
      curY += (targetY - curY) * 0.05;
      for (const el of layers) {
        const depth = Number(el.dataset.depth);
        el.style.transform = `translate3d(${(curX * depth).toFixed(1)}px, ${(curY * depth).toFixed(1)}px, 0)`;
      }
      if (Math.abs(targetX - curX) + Math.abs(targetY - curY) > 0.002) {
        raf = requestAnimationFrame(tick);
      } else {
        running = false;
      }
    };

    const onMove = (e: PointerEvent) => {
      targetX = e.clientX / window.innerWidth - 0.5;
      targetY = e.clientY / window.innerHeight - 0.5;
      if (!running) {
        running = true;
        raf = requestAnimationFrame(tick);
      }
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onMove);
      cancelAnimationFrame(raf);
    };
  }, []);

  const studioLayout = variant === "code-studio";

  return (
    /* `bg-ld-bg` is the fix for the flat background, and it is not cosmetic.

       This wrapper is `fixed` with a `z-index`, so it creates a stacking
       context. `mix-blend-mode` can only blend an element with the backdrop
       INSIDE its own stacking context, and the page's base colour was painted
       by an ancestor outside this one — so the grain layer below had nothing
       of substance to blend against and its contribution collapsed to almost
       nothing. Painting the base colour here puts it inside the group, so the
       grain blends against the real chrome colour and the result no longer
       depends on how a given engine treats group isolation.

       Measured on the composited output (overlay, 160px tile, dark #111210):
       blending against the base gives 9.4 levels peak-to-peak, while the
       isolated-group reading gives 54.7 and a mean luminance of 47 against a
       base of 17.6 — a milky grey wash rather than grain. Pinning the colour
       here is what makes the first outcome the only possible one.

       Visually redundant with the ancestor's own `bg-ld-bg` (same token, same
       value), so nothing else about the page changes. */
    <div
      ref={wrapRef}
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-ld-bg"
      aria-hidden
    >
      {/* Subtle Volumetric Green Lighting (P1-F) */}
      <div className="volumetric-light-container">
        <div data-depth="55" className="volumetric-beam volumetric-beam-top" />
        <div data-depth="30" className="volumetric-beam volumetric-beam-center" />
        <div data-depth="-40" className="volumetric-beam volumetric-beam-right" />
      </div>

      {/* Ambient glows (behind the grid) */}
      <div data-depth="70" className="absolute" style={{ left: "-12vw", top: "-14vh" }}>
        <div
          className="ambient-glow ambient-glow-a"
          style={{ width: "min(58vw, 760px)", height: "min(58vw, 760px)" }}
        />
      </div>
      <div
        data-depth="-50"
        className="absolute"
        style={studioLayout ? { right: "-14vw", top: "-8vh" } : { right: "-14vw", top: "30vh" }}
      >
        <div
          className="ambient-glow ambient-glow-b"
          style={{ width: "min(46vw, 620px)", height: "min(46vw, 620px)" }}
        />
      </div>
      <div data-depth="40" className="absolute" style={{ left: "28vw", bottom: "-24vh" }}>
        <div
          className="ambient-glow ambient-glow-c"
          style={{ width: "min(52vw, 680px)", height: "min(52vw, 680px)" }}
        />
      </div>

      {/* Tiny floating particles + connection nodes — homepage only, very
          low opacity. Picks up the same pointer-parallax loop above for
          free via data-depth; no additional JS. */}
      {variant === "home" ? (
        <div data-depth="20" className="absolute inset-x-0 top-0 h-[70vh] opacity-40" aria-hidden>
          <svg
            className="absolute left-[8vw] top-[20vh] h-16 w-16 text-ld-muted"
            viewBox="0 0 64 64"
            fill="none"
          >
            <path d="M10 40L30 20L46 34" stroke="currentColor" strokeWidth="0.75" opacity="0.5" />
            <circle className="hero-bg-particle" cx="10" cy="40" r="1.6" fill="currentColor" />
            <circle className="hero-bg-particle hero-bg-particle-d1" cx="30" cy="20" r="1.3" fill="currentColor" />
            <circle className="hero-bg-particle hero-bg-particle-d2" cx="46" cy="34" r="1.1" fill="currentColor" />
          </svg>
          <svg
            className="absolute right-[10vw] top-[42vh] h-14 w-14 text-ld-muted"
            viewBox="0 0 56 56"
            fill="none"
          >
            <path d="M12 14L34 30" stroke="currentColor" strokeWidth="0.75" opacity="0.5" />
            <circle className="hero-bg-particle hero-bg-particle-d1" cx="12" cy="14" r="1.4" fill="currentColor" />
            <circle className="hero-bg-particle hero-bg-particle-d2" cx="34" cy="30" r="1.1" fill="currentColor" />
          </svg>
        </div>
      ) : null}

      {/* Drafting grid spans the whole fixed layer — screen-space, not
          page-space, so every scroll depth sees it, not just the hero. The
          fade above it only softens near the reading area; it never fully
          erases the grid (see .bg-paper-fade). */}
      <div className="bg-engineering-grid absolute inset-0" />
      <div className="bg-paper-fade absolute inset-x-0 top-0 h-[75vh]" />

      {/* Registration marks at the corners of the drawing area. Drawn above the
          fold fade — the fade's solid zone would otherwise swallow the bottom
          pair entirely. Shorter than the grid so they clear the fold. */}
      <div className="registration-marks absolute inset-x-0 top-0 h-[62vh]">
        <RegistrationMark className="left-5 top-24 md:left-10" />
        <RegistrationMark className="right-5 top-24 md:right-10" />
        <RegistrationMark className="bottom-6 left-5 md:left-10" />
        <RegistrationMark className="bottom-6 right-5 md:right-10" />
      </div>

      {/* Film grain, last so it sits over the glows, grid and marks — but
          still inside this z-0 backdrop, so every page surface above it
          (cards, the cream document preview) stays untextured. */}
      <div className="bg-grain absolute inset-0" />
    </div>
  );
}
