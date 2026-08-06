"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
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

  /** The expanded desktop panel, for focus management. */
  const panelRef = useRef<HTMLElement>(null);
  /** The collapse/expand control inside the panel. Focus returns here when the
   *  overlay is dismissed by Escape or an outside click, so a keyboard user is
   *  put back on the control that opened it rather than at the top of the page. */
  const toggleRef = useRef<HTMLButtonElement>(null);
  /** True only when the CURRENT expansion came from a user action. Restoring a
   *  persisted "expanded" state on mount must not steal focus into the panel. */
  const userExpandedRef = useRef(false);

  useEffect(() => {
    try {
      // Only an explicit stored "false" restores the expanded state. An empty
      // store now means COLLAPSED, which is the opposite of the old default —
      // deliberate, because expanding is no longer a layout change but an
      // overlay with a scrim, and greeting a first-time visitor with a panel
      // covering the page would be indefensible. An existing user's explicit
      // preference is still restored exactly.
      setCollapsed(localStorage.getItem(COLLAPSE_KEY) !== "false");
    } catch {
      // Private-mode or blocked storage — fall back to the rail.
      setCollapsed(true);
    }
  }, []);

  const toggle = useCallback(() => {
    setCollapsed((prev) => {
      const next = !(prev ?? true);
      // Expanding is now what opens an overlay, so remember whether THIS
      // expansion was user-driven (see userExpandedRef above).
      userExpandedRef.current = !next;
      try {
        localStorage.setItem(COLLAPSE_KEY, String(next));
      } catch {
        // Persistence is best-effort; the toggle still works this session.
      }
      return next;
    });
  }, []);

  /** Collapses the overlay and returns focus to the control that opened it. */
  const dismissPanel = useCallback(() => {
    setCollapsed((prev) => {
      if (prev !== false) return prev;
      try {
        localStorage.setItem(COLLAPSE_KEY, "true");
      } catch {
        // Best-effort, as above.
      }
      return true;
    });
    userExpandedRef.current = false;
    toggleRef.current?.focus();
  }, []);

  // Keyboard toggle. Ctrl/Cmd+B is the convention (VS Code, Linear) and does
  // not collide with GlobalSearch's Ctrl/Cmd+K.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "b") {
        e.preventDefault();
        toggle();
      }
      if (e.key === "Escape") {
        setDrawerOpen(false);
        dismissPanel();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [toggle, dismissPanel]);

  // Route change closes the drawer. Without this it stays open over the new
  // page after tapping a link on mobile.
  useEffect(() => {
    setDrawerOpen(false);
  }, [pathname]);

  /**
   * Focus handling for the expanded desktop panel.
   *
   * The panel is behaviourally modal — it has a scrim and dismisses on an
   * outside click — so leaving focus loose in the dimmed, click-blocked page
   * behind it would be incoherent for a keyboard or screen-reader user. Focus
   * moves in on a USER-driven expansion (never on a restored one, which would
   * hijack focus on page load) and Tab cycles within the panel until it closes.
   */
  useEffect(() => {
    if (collapsed !== false) return;
    const panel = panelRef.current;
    if (!panel) return;
    // Desktop only: below md the panel is display:none and the separate mobile
    // drawer owns this interaction.
    if (!window.matchMedia("(min-width: 768px)").matches) return;

    if (userExpandedRef.current) {
      (toggleRef.current ?? panel).focus();
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Tab") return;
      const focusable = panel.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])'
      );
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      // Wrap at both ends, and pull focus back in if it has escaped entirely.
      if (!panel.contains(active)) {
        e.preventDefault();
        first.focus();
      } else if (e.shiftKey && active === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [collapsed]);

  // Prevent the page behind the drawer from scrolling while it is open.
  useEffect(() => {
    if (!drawerOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [drawerOpen]);

  // Collapsed until storage says otherwise — see the read effect above.
  const isCollapsed = collapsed ?? true;
  /** The desktop panel is an overlay only while expanded. */
  const overlayOpen = collapsed === false;

  return (
    <div className="relative flex min-h-dvh bg-ld-bg text-ld-text">
      {/* Background lives at shell level so every route gets it — previously it
          was mounted per-page and nine routes had none. */}
      <PageBackground variant={backgroundVariant} />

      {/* Desktop rail SPACER. `md:` and up only; below that it is the drawer.

          This is the whole fix for "expanding the sidebar shoves the page
          sideways". Previously the <aside> itself was the flex item and its
          width animated 64px -> 260px, so the content column was re-laid-out on
          every toggle and every element in it moved ~196px.

          Now the only thing in flow is this fixed-width spacer, reserving the
          COLLAPSED rail width and nothing more. It never changes size, so no
          toggle can move page content. The panel below is position:fixed and
          expands OVER the page instead — which also retires the old flex-item
          min-width hazard entirely, since a fixed element is not a flex item. */}
      <div className="hidden w-ldSidebarCollapsed shrink-0 md:block" aria-hidden />

      {/* Scrim. Desktop only — the mobile drawer carries its own. Sits above
          the content column (z-[1]) and below the panel, so the expanded rail
          reads as floating above a dimmed page, and any click that lands on the
          page dismisses it. */}
      {overlayOpen && (
        <button
          type="button"
          tabIndex={-1}
          aria-label="Collapse sidebar"
          onClick={dismissPanel}
          className="shell-scrim fixed inset-0 z-30 hidden md:block"
        />
      )}

      {/* Desktop panel: fixed, so its width is purely visual and costs the
          layout nothing. Only `width` transitions. */}
      <aside
        ref={panelRef}
        tabIndex={-1}
        role={overlayOpen ? "dialog" : undefined}
        aria-modal={overlayOpen ? true : undefined}
        aria-label={overlayOpen ? "Navigation" : undefined}
        className={`fixed inset-y-0 left-0 z-40 hidden min-w-0 overflow-hidden transition-[width] duration-300 ease-ldShell focus:outline-none motion-reduce:transition-none md:block ${
          isCollapsed ? "w-ldSidebarCollapsed" : "w-ldSidebar shell-panel-raised"
        }`}
      >
        <Sidebar collapsed={isCollapsed} onToggle={toggle} toggleRef={toggleRef} />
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
