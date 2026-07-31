"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";

import PageBackground, { type PageBackgroundVariant } from "@/components/PageBackground";
import Sidebar from "@/components/shell/Sidebar";
import ShellHeader from "@/components/shell/ShellHeader";

const COLLAPSE_KEY = "labdraft_sidebar_collapsed";

type Props = {
  children: ReactNode;
  /** Rendered inside the shell's content column, below the route. */
  footer?: ReactNode;
  /**
   * Background texture. Defaults to one shared look so every route gets the
   * same backdrop; a route that needs its own passes a variant.
   */
  backgroundVariant?: PageBackgroundVariant;
};

/**
 * The global application shell — sidebar + fixed header + background, mounted
 * once in app/layout.tsx so every route renders inside it.
 *
 * This is the fix for the actual cause of the UI inconsistency: there was no
 * shared shell, so each route supplied its own chrome (or none), and crossing a
 * route boundary changed the header's height, the nav's contents, and whether a
 * background existed at all.
 *
 * Client component because it owns the collapse state, its persistence and the
 * keyboard shortcut. It takes `children` and `footer` as slots, which keeps the
 * route tree and the footer server-rendered — nothing here forces pages into a
 * client boundary, and the server components inside `children` still render on
 * the server.
 */
export default function AppShell({ children, footer, backgroundVariant = "home" }: Props) {
  // `null` = not yet read from storage. Rendering a definite state before the
  // read would flash the wrong width on every load for anyone who collapsed it.
  const [collapsed, setCollapsed] = useState<boolean | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem(COLLAPSE_KEY) === "true");
    } catch {
      // Private-mode or blocked storage — fall back to expanded.
      setCollapsed(false);
    }
  }, []);

  const toggle = useCallback(() => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(COLLAPSE_KEY, String(next));
      } catch {
        // Persistence is best-effort; the toggle still works this session.
      }
      return next;
    });
  }, []);

  // Keyboard toggle. Ctrl/Cmd+B is the convention (VS Code, Linear) and does
  // not collide with GlobalSearch's Ctrl/Cmd+K.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "b") {
        e.preventDefault();
        toggle();
      }
      if (e.key === "Escape") setDrawerOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [toggle]);

  // Route change closes the drawer. Without this it stays open over the new
  // page after tapping a link on mobile.
  useEffect(() => {
    setDrawerOpen(false);
  }, [pathname]);

  // Prevent the page behind the drawer from scrolling while it is open.
  useEffect(() => {
    if (!drawerOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [drawerOpen]);

  const isCollapsed = collapsed ?? false;

  return (
    <div className="relative flex min-h-dvh bg-ld-bg text-ld-text">
      {/* Background lives at shell level so every route gets it — previously it
          was mounted per-page and nine routes had none. */}
      <PageBackground variant={backgroundVariant} />

      {/* Desktop sidebar. `md:` and up only; below that it is the drawer. */}
      {/* Width is a conditional class, not a data-attribute + CSS rule.
          `min-w-0` is load-bearing, and only `width` is transitioned — both
          were learned the hard way:

          1. This <aside> is a flex item, and a flex item's automatic minimum
             size is its content's min-content width. Left at `auto` it floors
             the element, so the class flips to w-ldSidebarCollapsed and the
             rail still measures 260px.
          2. Transitioning `min-width` alongside `width` reintroduces the same
             stall: the animating min-width pins the used width at the start
             value for the whole transition and it never settles at 64px.
             Measured — killing the transition snapped it to 64px instantly. */}
      <aside
        className={`sticky top-0 z-20 hidden h-dvh min-w-0 shrink-0 overflow-hidden transition-[width] duration-300 ease-ldShell motion-reduce:transition-none md:block ${
          isCollapsed ? "w-ldSidebarCollapsed" : "w-ldSidebar"
        }`}
      >
        <Sidebar collapsed={isCollapsed} onToggle={toggle} />
      </aside>

      {/* Mobile overlay drawer. */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <button
            type="button"
            aria-label="Close navigation"
            onClick={() => setDrawerOpen(false)}
            className="absolute inset-0 bg-black/50"
          />
          <div className="absolute inset-y-0 left-0 w-ldSidebar max-w-[85vw]">
            <Sidebar
              collapsed={false}
              onToggle={() => setDrawerOpen(false)}
              onNavigate={() => setDrawerOpen(false)}
            />
          </div>
        </div>
      )}

      {/* Content column. min-w-0 so wide route content scrolls inside itself
          rather than pushing the sidebar off-screen. */}
      <div className="relative z-[1] flex min-w-0 flex-1 flex-col">
        <ShellHeader onOpenDrawer={() => setDrawerOpen(true)} />
        {/* Deliberately a <div>, not a <main>. Every route already renders its
            own <main>, and wrapping them produced nested <main> elements on 13
            pages — invalid HTML, and it gives assistive tech two competing
            "main" landmarks with the outer one always winning. The shell owns
            the chrome; the page owns the landmark. */}
        <div className="min-w-0 flex-1">{children}</div>
        {footer}
      </div>
    </div>
  );
}
