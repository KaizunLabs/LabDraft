"use client";

import { useLayoutEffect, useRef, type RefObject } from "react";

/**
 * Animates an element's POSITION change across a layout switch, using the
 * FLIP technique (First, Last, Invert, Play).
 *
 * Why this rather than a CSS transition: the generator swaps from a centred
 * one-column form to a two-column form+preview layout. That is a layout
 * change, and layout properties (grid tracks, margins, width) cannot be
 * animated on the compositor — transitioning them janks the main thread for
 * the whole duration. FLIP instead lets the browser perform the new layout in
 * a single pass, measures the before/after positions, and then plays the
 * difference back as a `transform`, which IS composited. One layout pass, zero
 * layout thrash, and the motion runs off the main thread.
 *
 * Deliberately translation-only. A FLIP that also scales would distort the
 * form's text while it plays; the caller is expected to keep the element's
 * WIDTH constant across both states (see the generator's matched `max-w-2xl`
 * column) so only its x/y actually change.
 *
 * Honours prefers-reduced-motion by not animating at all — the layout still
 * switches, it simply switches instantly, which is the required fallback.
 */
export function useFlipShift(
  ref: RefObject<HTMLElement | null>,
  /** Change this to trigger a measure/animate pass. */
  key: unknown,
  options?: { durationMs?: number; easing?: string }
): void {
  const previousRect = useRef<DOMRect | null>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;

    const next = el.getBoundingClientRect();
    const previous = previousRect.current;
    previousRect.current = next;

    // First pass: nothing to animate from.
    if (!previous) return;
    if (typeof window === "undefined" || typeof el.animate !== "function") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const dx = previous.left - next.left;
    const dy = previous.top - next.top;
    // Sub-pixel drift is not a move worth animating.
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;

    el.animate(
      [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "translate(0, 0)" }],
      {
        duration: options?.durationMs ?? 420,
        easing: options?.easing ?? "cubic-bezier(0.4, 0, 0.2, 1)",
        fill: "none"
      }
    );
  }, [ref, key, options?.durationMs, options?.easing]);
}
