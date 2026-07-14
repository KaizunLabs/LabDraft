"use client";

import { useEffect, useRef } from "react";

export type PageBackgroundVariant =
  | "home"
  | "code-studio"
  | "practical-welcome"
  | "practical-bulk-method"
  | "practical-bulk-form"
  | "practical-single";

type Props = { variant: PageBackgroundVariant };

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
export default function PageBackground({ variant }: Props) {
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
    <div ref={wrapRef} className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden>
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
    </div>
  );
}
