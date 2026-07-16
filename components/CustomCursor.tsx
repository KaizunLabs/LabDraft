"use client";

import { useEffect, useRef, useState } from "react";

const LERP = 0.18;
const DOT = 8;
const DOT_HALF = DOT / 2;
const RING = 32;
const RING_HALF = RING / 2;

function isInteractiveHover(el: Element | null): boolean {
  if (!el || !(el instanceof Element)) return false;
  return Boolean(
    el.closest('a[href], button, [role="button"], [data-ld-cursor-interactive], summary, label[for]')
  );
}

/** Text-entry fields show the native I-beam (see globals.css), so the custom
 *  dot/ring fade out over them instead of covering the beam. */
const TEXT_FIELD_SELECTOR =
  'textarea, [contenteditable="true"], input:not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="file"]):not([type="button"]):not([type="submit"]):not([type="color"])';

function isTextFieldHover(el: Element | null): boolean {
  if (!el || !(el instanceof Element)) return false;
  return Boolean(el.closest(TEXT_FIELD_SELECTOR));
}

function applyGpuLayer(el: HTMLElement | SVGElement) {
  el.style.willChange = "transform";
  el.style.backfaceVisibility = "hidden";
  el.style.setProperty("-webkit-backface-visibility", "hidden");
}

export default function CustomCursor() {
  const innerRef = useRef<HTMLDivElement>(null);
  const outerRef = useRef<SVGSVGElement>(null);
  const targetPos = useRef({ x: 0, y: 0 });
  const outerPos = useRef({ x: 0, y: 0 });
  const rafRef = useRef<number | null>(null);
  const visibleRef = useRef(true);
  const overTextFieldRef = useRef(false);
  const interactiveRef = useRef(false);
  const clickRef = useRef(false);
  const snappedRef = useRef(false);
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const coarse = window.matchMedia("(pointer: coarse)");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const decide = () => {
      const ok = !coarse.matches && !reduced.matches;
      setEnabled(ok);
      if (ok) {
        document.documentElement.setAttribute("data-ld-custom-cursor", "");
      } else {
        document.documentElement.removeAttribute("data-ld-custom-cursor");
      }
    };
    decide();
    coarse.addEventListener("change", decide);
    reduced.addEventListener("change", decide);
    return () => {
      coarse.removeEventListener("change", decide);
      reduced.removeEventListener("change", decide);
      document.documentElement.removeAttribute("data-ld-custom-cursor");
    };
  }, []);

  useEffect(() => {
    if (!enabled) return;

    const inner = innerRef.current;
    const outer = outerRef.current;
    if (!inner || !outer) return;

    applyGpuLayer(inner);
    applyGpuLayer(outer);

    inner.style.transition = "opacity 180ms ease";
    outer.style.transition = "opacity 180ms ease";

    const paint = () => {
      const interactive = interactiveRef.current;
      const clicking = clickRef.current;
      const baseScale = clicking ? 0.75 : 1;
      const dotScale = interactive ? 0.4 * baseScale : baseScale;
      const ringScale = interactive ? 1.8 * baseScale : baseScale;

      inner.style.transform = `translate(${targetPos.current.x - DOT_HALF}px, ${targetPos.current.y - DOT_HALF}px) scale(${dotScale}) translateZ(0)`;
      outer.style.transform = `translate(${outerPos.current.x - RING_HALF}px, ${outerPos.current.y - RING_HALF}px) scale(${ringScale}) translateZ(0)`;
    };

    const loop = () => {
      outerPos.current.x += (targetPos.current.x - outerPos.current.x) * LERP;
      outerPos.current.y += (targetPos.current.y - outerPos.current.y) * LERP;

      const vis = visibleRef.current && !overTextFieldRef.current ? "1" : "0";
      inner.style.opacity = vis;
      outer.style.opacity = vis;

      paint();
      rafRef.current = requestAnimationFrame(loop);
    };

    const move = (e: MouseEvent) => {
      targetPos.current = { x: e.clientX, y: e.clientY };

      if (!snappedRef.current) {
        outerPos.current = { x: e.clientX, y: e.clientY };
        snappedRef.current = true;
      }

      const hit = document.elementFromPoint(e.clientX, e.clientY);
      interactiveRef.current = isInteractiveHover(hit);
      overTextFieldRef.current = isTextFieldHover(hit);
    };

    const onDown = () => {
      clickRef.current = true;
    };

    const onUp = () => {
      clickRef.current = false;
    };

    const hide = () => {
      visibleRef.current = false;
    };
    const show = () => {
      visibleRef.current = true;
    };

    window.addEventListener("mousemove", move, { passive: true });
    window.addEventListener("mousedown", onDown);
    window.addEventListener("mouseup", onUp);
    document.documentElement.addEventListener("mouseleave", hide);
    document.documentElement.addEventListener("mouseenter", show);
    window.addEventListener("blur", hide);
    window.addEventListener("focus", show);

    rafRef.current = requestAnimationFrame(loop);

    return () => {
      snappedRef.current = false;
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("mouseup", onUp);
      document.documentElement.removeEventListener("mouseleave", hide);
      document.documentElement.removeEventListener("mouseenter", show);
      window.removeEventListener("blur", hide);
      window.removeEventListener("focus", show);
    };
  }, [enabled]);

  if (!enabled) return null;

  return (
    <>
      <div
        ref={innerRef}
        aria-hidden
        className="ld-cursor-dot pointer-events-none fixed left-0 top-0 rounded-full bg-white"
        style={{
          width: DOT,
          height: DOT,
          zIndex: 99999,
          mixBlendMode: "difference"
        }}
      />
      <svg
        ref={outerRef}
        width={RING}
        height={RING}
        viewBox="0 0 32 32"
        aria-hidden
        className="ld-cursor-ring pointer-events-none fixed left-0 top-0 overflow-visible"
        style={{
          zIndex: 99998,
          mixBlendMode: "difference"
        }}
      >
        <circle cx="16" cy="16" r="15" fill="none" stroke="white" strokeWidth="1.5" />
      </svg>
    </>
  );
}
