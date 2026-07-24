"use client";

import { useLayoutEffect, useRef, useState } from "react";

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

type Box = { width: number; height: number; left: number; top: number };

const PAD_X = 40;
const PAD_TOP = 24;
const PAD_BOTTOM = 70;

/**
 * Oversized, low-opacity "LABDRAFT" wordmark — a purely decorative signature
 * moment between the hero and the trust section. The wordmark itself stays
 * static; a CAD/Figma-style blueprint overlay (dashed bbox, corner handles,
 * registration marks, a dimension line, two connector lines) is measured
 * against its *actual* rendered bounding box and reacts to scroll (fade-in +
 * two lines self-drawing) and mouse movement (tiny parallax on the
 * annotations only), reusing the exact rAF-guarded patterns already proven
 * in HomeScrollContext.tsx (scroll) and PageBackground.tsx (pointer lerp).
 */
export default function WordmarkBlueprint() {
  const sectionRef = useRef<HTMLElement>(null);
  const wordmarkRef = useRef<HTMLSpanElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [box, setBox] = useState<Box | null>(null);

  // Measure the wordmark's real rendered box relative to the section — on
  // mount, on resize, and once the real font swaps in (font-display: swap
  // means the fallback-font metrics at first paint differ from Bricolage
  // Grotesque's, which would otherwise leave the overlay visibly misaligned).
  useLayoutEffect(() => {
    const section = sectionRef.current;
    const word = wordmarkRef.current;
    if (!section || !word) return;

    function measure() {
      const sectionRect = section!.getBoundingClientRect();
      const wordRect = word!.getBoundingClientRect();
      setBox({
        width: wordRect.width,
        height: wordRect.height,
        left: wordRect.left - sectionRect.left,
        top: wordRect.top - sectionRect.top
      });
    }

    measure();

    let resizeTimer = 0;
    const onResize = () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(measure, 150);
    };
    window.addEventListener("resize", onResize);

    let cancelled = false;
    if (typeof document !== "undefined" && document.fonts) {
      document.fonts.ready.then(() => {
        if (!cancelled) measure();
      });
    }

    return () => {
      cancelled = true;
      window.clearTimeout(resizeTimer);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  // Scroll-driven fade/draw + pointer parallax, both gated behind an
  // IntersectionObserver so nothing runs while the section is off-screen.
  // Reduced motion takes a separate, simpler branch: reveal fully drawn and
  // static, no rAF loops at all.
  useLayoutEffect(() => {
    const section = sectionRef.current;
    const svg = svgRef.current;
    if (!section || !svg || !box) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const coarse = window.matchMedia("(pointer: coarse)").matches;

    if (reduced) {
      const io = new IntersectionObserver(
        ([entry]) => {
          if (entry.isIntersecting) {
            svg.style.opacity = "1";
            svg.querySelectorAll<SVGPathElement>("[data-draw]").forEach((el) => {
              el.style.strokeDashoffset = "0";
            });
            io.disconnect();
          }
        },
        { threshold: 0.15 }
      );
      io.observe(section);
      return () => io.disconnect();
    }

    const layers = Array.from(svg.querySelectorAll<SVGGElement>("[data-depth]"));
    const drawLines = Array.from(svg.querySelectorAll<SVGPathElement>("[data-draw]"));

    let scrollRaf = 0;
    let scrollOn = false;
    const applyScrollProgress = () => {
      scrollRaf = 0;
      const rect = section.getBoundingClientRect();
      const vh = window.innerHeight;
      const progress = clamp01((vh - rect.top) / (vh + rect.height));
      svg.style.opacity = String(clamp01(progress / 0.3));
      const drawProgress = clamp01((progress - 0.15) / 0.45);
      drawLines.forEach((el) => {
        el.style.strokeDashoffset = String(1 - drawProgress);
      });
    };
    const onScroll = () => {
      if (scrollRaf) return;
      scrollRaf = requestAnimationFrame(applyScrollProgress);
    };

    let pointerRaf = 0;
    let pointerOn = false;
    let targetX = 0;
    let targetY = 0;
    let curX = 0;
    let curY = 0;
    let pointerRunning = false;
    const pointerTick = () => {
      curX += (targetX - curX) * 0.05;
      curY += (targetY - curY) * 0.05;
      for (const el of layers) {
        const depth = Number(el.dataset.depth);
        el.style.transform = `translate3d(${(curX * depth).toFixed(1)}px, ${(curY * depth).toFixed(1)}px, 0)`;
      }
      if (Math.abs(targetX - curX) + Math.abs(targetY - curY) > 0.002) {
        pointerRaf = requestAnimationFrame(pointerTick);
      } else {
        pointerRunning = false;
      }
    };
    const onMove = (e: PointerEvent) => {
      targetX = e.clientX / window.innerWidth - 0.5;
      targetY = e.clientY / window.innerHeight - 0.5;
      if (!pointerRunning) {
        pointerRunning = true;
        pointerRaf = requestAnimationFrame(pointerTick);
      }
    };

    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          if (!scrollOn) {
            window.addEventListener("scroll", onScroll, { passive: true });
            applyScrollProgress();
            scrollOn = true;
          }
          if (!coarse && !pointerOn) {
            window.addEventListener("pointermove", onMove, { passive: true });
            pointerOn = true;
          }
        } else {
          if (scrollOn) {
            window.removeEventListener("scroll", onScroll);
            cancelAnimationFrame(scrollRaf);
            scrollOn = false;
          }
          if (pointerOn) {
            window.removeEventListener("pointermove", onMove);
            cancelAnimationFrame(pointerRaf);
            pointerOn = false;
          }
        }
      },
      { root: null, rootMargin: "200px 0px 200px 0px", threshold: 0 }
    );
    io.observe(section);

    return () => {
      io.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pointermove", onMove);
      cancelAnimationFrame(scrollRaf);
      cancelAnimationFrame(pointerRaf);
    };
  }, [box]);

  const svgW = box ? box.width + PAD_X * 2 : 0;
  const svgH = box ? box.height + PAD_TOP + PAD_BOTTOM : 0;

  return (
    <section ref={sectionRef} aria-hidden className="relative overflow-hidden py-24 md:py-32">
      <div className="relative flex items-center justify-center">
        <span
          ref={wordmarkRef}
          className="wordmark-blueprint-text select-none whitespace-nowrap font-display font-extrabold text-ld-text"
        >
          LABDRAFT
        </span>
      </div>

      {box ? (
        <svg
          ref={svgRef}
          className="pointer-events-none absolute"
          style={{ left: box.left - PAD_X, top: box.top - PAD_TOP, width: svgW, height: svgH, opacity: 0 }}
          viewBox={`0 0 ${svgW} ${svgH}`}
          fill="none"
        >
          {/* Dashed bounding box, matching the wordmark's real dimensions. */}
          <rect
            x={PAD_X}
            y={PAD_TOP}
            width={box.width}
            height={box.height}
            stroke="rgb(var(--ld-border))"
            strokeWidth="1"
            strokeDasharray="4 5"
          />

          {/* Corner handles — top-left, bottom-right. */}
          <g data-depth="6">
            <rect
              x={PAD_X - 3}
              y={PAD_TOP - 3}
              width="6"
              height="6"
              stroke="rgb(var(--ld-text) / 0.4)"
              strokeWidth="1"
            />
            <rect
              x={PAD_X + box.width - 3}
              y={PAD_TOP + box.height - 3}
              width="6"
              height="6"
              stroke="rgb(var(--ld-text) / 0.4)"
              strokeWidth="1"
            />
          </g>

          {/* Registration marks — top-right, bottom-left. Same crosshair-in-
              circle construction as PageBackground's RegistrationMark. */}
          <g data-depth="10">
            <g transform={`translate(${PAD_X + box.width + 12}, ${PAD_TOP - 12})`}>
              <path d="M6 0v12M0 6h12" stroke="rgb(var(--ld-text) / 0.35)" strokeWidth="1" />
              <circle cx="6" cy="6" r="4" stroke="rgb(var(--ld-text) / 0.35)" strokeWidth="1" />
            </g>
            <g transform={`translate(${PAD_X - 12}, ${PAD_TOP + box.height})`}>
              <path d="M6 0v12M0 6h12" stroke="rgb(var(--ld-text) / 0.35)" strokeWidth="1" />
              <circle cx="6" cy="6" r="4" stroke="rgb(var(--ld-text) / 0.35)" strokeWidth="1" />
            </g>
          </g>

          {/* Dimension line under the baseline — a real measurement, the
              wordmark's actual rendered width. */}
          <g data-depth="4">
            <path
              d={`M${PAD_X} ${PAD_TOP + box.height + 24}h${box.width}`}
              stroke="rgb(var(--ld-muted))"
              strokeWidth="1"
            />
            <path d={`M${PAD_X} ${PAD_TOP + box.height + 18}v12`} stroke="rgb(var(--ld-muted))" strokeWidth="1" />
            <path
              d={`M${PAD_X + box.width} ${PAD_TOP + box.height + 18}v12`}
              stroke="rgb(var(--ld-muted))"
              strokeWidth="1"
            />
            <text
              x={PAD_X + box.width / 2}
              y={PAD_TOP + box.height + 42}
              textAnchor="middle"
              fontSize="10"
              fontFamily="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"
              fill="rgb(var(--ld-muted))"
            >
              {Math.round(box.width)}px
            </text>
          </g>

          {/* Connector lines — self-draw as the section scrolls into view. */}
          <g data-depth="8">
            <path
              data-draw
              d={`M${PAD_X - 6} ${PAD_TOP + box.height + 18}L${PAD_X + box.width / 2} ${PAD_TOP + box.height + 40}`}
              stroke="rgb(var(--ld-text) / 0.18)"
              strokeWidth="1"
              pathLength="1"
              strokeDasharray="1"
              strokeDashoffset="1"
            />
            <path
              data-draw
              d={`M${PAD_X + box.width + 18} ${PAD_TOP - 6}L${PAD_X} ${PAD_TOP}`}
              stroke="rgb(var(--ld-text) / 0.18)"
              strokeWidth="1"
              pathLength="1"
              strokeDasharray="1"
              strokeDashoffset="1"
            />
          </g>
        </svg>
      ) : null}
    </section>
  );
}
