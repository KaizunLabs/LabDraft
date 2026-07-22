"use client";

import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";

export const THEME_KEY = "labdraft_theme";

function applyTheme(theme: "light" | "dark") {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // storage unavailable — theme still applies for this page
  }
}

/** Total reveal time. The icon morph (globals.css) is timed to this. */
const REVEAL_MS = 650;

/** Minimal structural type so we don't depend on lib.dom shipping
 *  ViewTransition typings — the feature is detected at runtime anyway. */
type ViewTransitionLike = {
  ready: Promise<void>;
  finished: Promise<void>;
  skipTransition: () => void;
};

type DocumentWithVT = Document & {
  startViewTransition?: (update: () => void) => ViewTransitionLike;
};

export default function ThemeToggle({ className = "" }: { className?: string }) {
  // Render a stable placeholder until mounted so SSR markup never mismatches.
  const [theme, setTheme] = useState<"light" | "dark" | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const vtRef = useRef<ViewTransitionLike | null>(null);
  // The icon-morph animation should play on toggle, not on initial hydration.
  const hasToggledRef = useRef(false);

  useEffect(() => {
    setTheme(document.documentElement.dataset.theme === "dark" ? "dark" : "light");
  }, []);

  function toggle() {
    const next = theme === "dark" ? "light" : "dark";
    hasToggledRef.current = true;

    const doc = document as DocumentWithVT;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    // WebKit (desktop Safari and — since Apple mandates it — every browser on
    // iOS, "mobile" included) supports startViewTransition but doesn't apply
    // our clip-path Element.animate() to the ::view-transition-new(root)
    // pseudo-element the way Chromium/Firefox do; it silently falls back to
    // WebKit's own default cross-fade instead. That fallback has no relation
    // to the click point (looks like it always starts from the centre) and
    // runs on WebKit's own timing (reads as laggier than the real 650ms
    // reveal). Chromium/Firefox (Windows/Linux/Android) render the intended
    // circular wipe correctly, so this fallback is WebKit-only.
    const isWebKit = typeof navigator !== "undefined" && navigator.vendor === "Apple Computer, Inc.";

    // Fallback: no View Transitions support, WebKit's broken pseudo-element
    // animation, reduced motion, or a hidden tab (the browser would skip the
    // transition anyway) — switch instantly rather than show a broken effect.
    if (!doc.startViewTransition || isWebKit || reducedMotion || document.visibilityState === "hidden") {
      setTheme(next);
      applyTheme(next);
      return;
    }

    // A second click mid-reveal: finish the old transition immediately so the
    // new one starts from settled state instead of stacking.
    vtRef.current?.skipTransition();

    // Reveal origin: the exact centre of the toggle button.
    const rect = btnRef.current?.getBoundingClientRect();
    const x = rect ? rect.left + rect.width / 2 : window.innerWidth / 2;
    const y = rect ? rect.top + rect.height / 2 : 0;
    // Radius to the farthest viewport corner, so the circle always covers everything.
    const r = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));

    // Freeze per-element color/border/shadow transitions while the wipe runs:
    // the "new" snapshot is live, so without this each element would *also*
    // run its own 200-250ms color transition inside the circle, smearing the
    // reveal edge. With them frozen, the circle sweeps over fully-settled
    // colors — an element changes exactly when the edge passes it.
    document.documentElement.setAttribute("data-ld-theme-wipe", "");

    const vt = doc.startViewTransition(() => {
      // Synchronous commit so the snapshot pair is exactly old-theme/new-theme
      // (React 18 would otherwise defer the icon swap past the snapshot).
      flushSync(() => setTheme(next));
      applyTheme(next);
    });
    vtRef.current = vt;

    vt.ready
      .then(() => {
        document.documentElement.animate(
          { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
          {
            duration: REVEAL_MS,
            easing: "cubic-bezier(0.45, 0, 0.25, 1)",
            pseudoElement: "::view-transition-new(root)"
          }
        );
      })
      .catch(() => {
        // Transition was skipped (rapid clicks, tab hidden) — theme is applied.
      });

    vt.finished.finally(() => {
      if (vtRef.current === vt) vtRef.current = null;
      document.documentElement.removeAttribute("data-ld-theme-wipe");
    });
  }

  return (
    <button
      ref={btnRef}
      type="button"
      onClick={toggle}
      className={`theme-toggle-btn ${className}`.trim()}
      aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
      title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
    >
      {/* key remounts the wrapper each switch so the morph keyframe replays;
          the class is only added after a real toggle so hydration stays still */}
      <span
        key={theme ?? "initial"}
        className={hasToggledRef.current ? "theme-toggle-icon-morph" : undefined}
        style={{ display: "inline-flex" }}
        aria-hidden
      >
        {theme === "dark" ? (
          // Sun
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
            <circle cx="12" cy="12" r="4" stroke="currentColor" strokeWidth="1.6" />
            <path
              d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6L17 7M7 17l-1.4 1.4"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          </svg>
        ) : (
          // Moon
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
            <path
              d="M20 14.5A8 8 0 019.5 4 8 8 0 1020 14.5z"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
          </svg>
        )}
      </span>
    </button>
  );
}
