"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";

export const NAV_FROM_HOME_KEY = "labdraft_nav_from_home";

type HomeScrollContextValue = {
  isHome: boolean;
  navBrandVisible: boolean;
  /** True while the click-nav exit animation is hiding the hero. */
  heroExiting: boolean;
  runNavTransition: (href?: string) => void;
};

const defaultValue: HomeScrollContextValue = {
  isHome: false,
  navBrandVisible: true,
  heroExiting: false,
  runNavTransition: () => {}
};

const HomeScrollContext = createContext<HomeScrollContextValue>(defaultValue);

export function useHomeScroll() {
  return useContext(HomeScrollContext);
}

function isMobile() {
  return typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches;
}

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Scroll distance (px) over which the hero fully hands off to the navbar. */
const FADE_RANGE = 340;
/** Details (tagline, subtext, CTAs) finish fading at this fraction of the range. */
const DETAILS_END = 0.55;
/** Brand (title + hero logo) fades over this window — it outlasts the details
 *  so the page never looks abruptly emptied by a small scroll. */
const BRAND_START = 0.12;
const BRAND_END = 0.85;
/** navbar brand fades in/out around this progress, with hysteresis so the
 *  boundary can't flicker. */
const NAV_ON = 0.78;
const NAV_OFF = 0.68;

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/**
 * Flies a clone of `source` into `target`'s position — the brand handoff for
 * click navigation. Ease-in-out with natural acceleration, GPU transforms
 * only, and the clone holds full opacity for the first two thirds of the
 * flight so it visibly *arrives* at the navbar before crossfading away
 * (the nav brand fades in underneath it at the same time).
 */
async function flyClone(source: HTMLElement, target: HTMLElement) {
  const src = source.getBoundingClientRect();
  const tgt = target.getBoundingClientRect();
  const clone = source.cloneNode(true) as HTMLElement;
  const startOpacity = getComputedStyle(source).opacity || "1";

  clone.style.position = "fixed";
  clone.style.left = `${src.left}px`;
  clone.style.top = `${src.top}px`;
  clone.style.width = `${src.width}px`;
  clone.style.height = `${src.height}px`;
  clone.style.margin = "0";
  clone.style.zIndex = "100000";
  clone.style.pointerEvents = "none";
  clone.style.transformOrigin = "center center";
  // The source may carry scroll-driven inline opacity/transform; the rect
  // already reflects them, so the clone starts clean.
  clone.style.transform = "translateZ(0)";
  clone.style.opacity = startOpacity;
  clone.style.willChange = "transform, opacity";

  document.body.appendChild(clone);

  const dx = tgt.left + tgt.width / 2 - (src.left + src.width / 2);
  const dy = tgt.top + tgt.height / 2 - (src.top + src.height / 2);
  const scaleX = tgt.width / src.width;
  const scaleY = tgt.height / src.height;

  const anim = clone.animate(
    [
      { transform: "translateZ(0) scale(1)", opacity: startOpacity },
      { transform: `translate(${dx * 0.6}px, ${dy * 0.6}px) translateZ(0) scale(${1 - (1 - scaleX) * 0.55}, ${1 - (1 - scaleY) * 0.55})`, opacity: startOpacity, offset: 0.62 },
      { transform: `translate(${dx}px, ${dy}px) translateZ(0) scale(${scaleX}, ${scaleY})`, opacity: 0 }
    ],
    { duration: 680, easing: "cubic-bezier(0.65, 0.05, 0.25, 1)", fill: "forwards" }
  );

  await new Promise<void>((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clone.remove();
      resolve();
    };
    anim.addEventListener("finish", finish);
    anim.addEventListener("cancel", finish);
    window.setTimeout(finish, 760); // safety net
  });
}

export function HomeScrollProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [navBrandVisible, setNavBrandVisible] = useState(false);
  const [heroExiting, setHeroExiting] = useState(false);
  const navVisibleRef = useRef(false);
  const transitioningRef = useRef(false);
  const rafRef = useRef<number | null>(null);

  const setNavVisible = useCallback((v: boolean) => {
    if (navVisibleRef.current === v) return;
    navVisibleRef.current = v;
    setNavBrandVisible(v);
  }, []);

  /**
   * P2: scroll-proportional hero fade. Runs outside React — one rAF per
   * scroll burst writes opacity/transform (GPU properties only) straight
   * onto the annotated elements, so there are zero re-renders and reverse
   * scrolling restores the hero along the exact same curve.
   */
  const applyScrollFade = useCallback(() => {
    rafRef.current = null;
    if (transitioningRef.current) return;

    const p = clamp01(window.scrollY / FADE_RANGE);
    const reduced = prefersReducedMotion();

    const details = document.querySelectorAll<HTMLElement>("[data-hero-fade]");
    const brand = document.querySelectorAll<HTMLElement>("[data-hero-fade-brand]");

    const detailOpacity = 1 - clamp01(p / DETAILS_END);
    const brandOpacity = 1 - clamp01((p - BRAND_START) / (BRAND_END - BRAND_START));

    details.forEach((el) => {
      el.style.opacity = String(detailOpacity);
      el.style.transform = reduced ? "" : `translateY(${(-26 * p).toFixed(2)}px)`;
    });
    brand.forEach((el) => {
      el.style.opacity = String(brandOpacity);
      el.style.transform = reduced
        ? ""
        : `translateY(${(-16 * p).toFixed(2)}px) scale(${(1 - 0.04 * p).toFixed(4)})`;
    });

    // Hysteresis keeps the navbar brand from flickering at the boundary.
    if (p >= NAV_ON) setNavVisible(true);
    else if (p <= NAV_OFF) setNavVisible(false);
  }, [setNavVisible]);

  const runForward = useCallback(
    async (href?: string) => {
      if (href) {
        sessionStorage.setItem(NAV_FROM_HOME_KEY, "1");
        window.setTimeout(() => router.push(href), 480);
        // Deep into the page the brand already lives in the navbar — no flight needed.
        if (navVisibleRef.current) return;
      }

      if (transitioningRef.current) return;
      transitioningRef.current = true;

      const heroTitle = document.querySelector<HTMLElement>("[data-hero-brand-title]");
      const heroLogo = document.querySelector<HTMLElement>("[data-hero-brand-logo]");
      const navTitle = document.querySelector<HTMLElement>("[data-nav-brand-text]");
      const navLogo = document.querySelector<HTMLElement>("[data-nav-brand-logo]");

      setHeroExiting(true);

      if (isMobile() || prefersReducedMotion()) {
        window.setTimeout(() => setNavVisible(true), 200);
        transitioningRef.current = false;
        return;
      }

      // Nav brand fades in while the clones are still arriving (~65% of the
      // flight) so the handoff is a crossfade, not a swap.
      window.setTimeout(() => setNavVisible(true), 440);

      const tasks: Promise<void>[] = [];
      if (heroTitle && navTitle) tasks.push(flyClone(heroTitle, navTitle));
      if (heroLogo && navLogo) tasks.push(flyClone(heroLogo, navLogo));
      await Promise.all(tasks);

      setNavVisible(true);
      transitioningRef.current = false;
    },
    [router, setNavVisible]
  );

  useEffect(() => {
    const onScroll = () => {
      if (rafRef.current !== null) return;
      rafRef.current = requestAnimationFrame(applyScrollFade);
    };

    // If the click-exit finished without navigation (rare), or the page loads
    // pre-scrolled, settle to the right state immediately.
    applyScrollFade();

    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [applyScrollFade]);

  return (
    <HomeScrollContext.Provider
      value={{
        isHome: true,
        navBrandVisible,
        heroExiting,
        runNavTransition: runForward
      }}
    >
      {children}
    </HomeScrollContext.Provider>
  );
}
