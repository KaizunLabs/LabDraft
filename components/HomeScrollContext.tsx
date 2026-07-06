"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";

export const NAV_FROM_HOME_KEY = "labdraft_nav_from_home";

type HomeScrollContextValue = {
  isHome: boolean;
  navBrandVisible: boolean;
  heroBrandVisible: boolean;
  heroDetailsVisible: boolean;
  runNavTransition: (href?: string) => void;
};

const defaultValue: HomeScrollContextValue = {
  isHome: false,
  navBrandVisible: true,
  heroBrandVisible: true,
  heroDetailsVisible: true,
  runNavTransition: () => {}
};

const HomeScrollContext = createContext<HomeScrollContextValue>(defaultValue);

export function useHomeScroll() {
  return useContext(HomeScrollContext);
}

function isMobile() {
  return typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches;
}

async function flyClone(source: HTMLElement, target: HTMLElement) {
  const src = source.getBoundingClientRect();
  const tgt = target.getBoundingClientRect();
  const clone = source.cloneNode(true) as HTMLElement;

  clone.style.position = "fixed";
  clone.style.left = `${src.left}px`;
  clone.style.top = `${src.top}px`;
  clone.style.width = `${src.width}px`;
  clone.style.height = `${src.height}px`;
  clone.style.margin = "0";
  clone.style.zIndex = "100000";
  clone.style.pointerEvents = "none";
  clone.style.transformOrigin = "center center";
  clone.style.transition =
    "transform 500ms cubic-bezier(0.16, 1, 0.3, 1), opacity 500ms cubic-bezier(0.16, 1, 0.3, 1)";

  document.body.appendChild(clone);

  await new Promise<void>((resolve) => {
    requestAnimationFrame(() => {
      const dx = tgt.left + tgt.width / 2 - (src.left + src.width / 2);
      const dy = tgt.top + tgt.height / 2 - (src.top + src.height / 2);
      const scaleX = tgt.width / src.width;
      const scaleY = tgt.height / src.height;
      clone.style.transform = `translate(${dx}px, ${dy}px) scale(${scaleX}, ${scaleY})`;
      clone.style.opacity = "0";
    });

    const done = () => {
      clone.removeEventListener("transitionend", done);
      clone.remove();
      resolve();
    };
    clone.addEventListener("transitionend", done);
    window.setTimeout(done, 520);
  });
}

export function HomeScrollProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [navBrandVisible, setNavBrandVisible] = useState(false);
  const [heroBrandVisible, setHeroBrandVisible] = useState(true);
  const [heroDetailsVisible, setHeroDetailsVisible] = useState(true);
  const scrolledPastRef = useRef(false);
  const transitioningRef = useRef(false);

  const runForward = useCallback(
    async (href?: string) => {
      if (href) {
        sessionStorage.setItem(NAV_FROM_HOME_KEY, "1");
        window.setTimeout(() => router.push(href), 400);
        if (scrolledPastRef.current) return;
      }

      if (transitioningRef.current) return;
      transitioningRef.current = true;

    const heroTitle = document.querySelector("[data-hero-brand-title]") as HTMLElement | null;
    const heroLogo = document.querySelector("[data-hero-brand-logo]") as HTMLElement | null;
    const navTitle = document.querySelector("[data-nav-brand-text]") as HTMLElement | null;
    const navLogo = document.querySelector("[data-nav-brand-logo]") as HTMLElement | null;

    setHeroDetailsVisible(false);

    if (isMobile()) {
      setHeroBrandVisible(false);
      window.setTimeout(() => setNavBrandVisible(true), 200);
      transitioningRef.current = false;
      return;
    }

    setHeroBrandVisible(false);

    const tasks: Promise<void>[] = [];
    if (heroTitle && navTitle) tasks.push(flyClone(heroTitle, navTitle));
    if (heroLogo && navLogo) tasks.push(flyClone(heroLogo, navLogo));
    await Promise.all(tasks);

    setNavBrandVisible(true);
    transitioningRef.current = false;
  }, [router]);

  const runReverse = useCallback(() => {
    setNavBrandVisible(false);
    setHeroBrandVisible(true);
    setHeroDetailsVisible(true);
  }, []);

  useEffect(() => {
    const onScroll = () => {
      if (transitioningRef.current) return;
      if (window.scrollY > 80 && !scrolledPastRef.current) {
        scrolledPastRef.current = true;
        void runForward();
      } else if (window.scrollY <= 80 && scrolledPastRef.current) {
        scrolledPastRef.current = false;
        runReverse();
      }
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [runForward, runReverse]);

  return (
    <HomeScrollContext.Provider
      value={{
        isHome: true,
        navBrandVisible,
        heroBrandVisible,
        heroDetailsVisible,
        runNavTransition: runForward
      }}
    >
      {children}
    </HomeScrollContext.Provider>
  );
}

export function HomeScrollReset() {
  useEffect(() => {
    if (sessionStorage.getItem(NAV_FROM_HOME_KEY)) {
      sessionStorage.removeItem(NAV_FROM_HOME_KEY);
    }
  }, []);
  return null;
}
