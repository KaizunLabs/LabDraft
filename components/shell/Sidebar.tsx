"use client";


import type { RefObject } from "react";

import SidebarNav from "@/components/shell/SidebarNav";
import { Collapse, Expand } from "@/lib/icons";

type Props = {
  collapsed: boolean;
  onToggle: () => void;
  /** Closes the mobile drawer after navigating. No-op on desktop. */
  onNavigate?: () => void;
  /** Lets the shell return focus here when the expanded overlay is dismissed
   *  by Escape or an outside click. */
  toggleRef?: RefObject<HTMLButtonElement>;
};

/**
 * The retractable left sidebar.
 *
 * Width is driven by a `data-collapsed` attribute and animated in globals.css
 * rather than by an inline style. That is deliberate: setting the width inline
 * means React writes the new value in the same frame the attribute flips, and
 * the browser cancels the transition before it starts.
 *
 * Active marking is delegated to isNavItemActive() so this component and the
 * mobile drawer cannot disagree about which item is current.
 */
export default function Sidebar({ collapsed, onToggle, onNavigate, toggleRef }: Props) {
  return (
    <div className="relative flex h-full w-full min-w-0 flex-col overflow-hidden border-r border-ld-border bg-ld-inset">
      {/* Two decorative backdrop layers. Both are `absolute inset-0` with no
          z-index (stacking order 6, DOM order), and both are declared BEFORE
          the real content below — which is given `relative` so it also enters
          stacking order 6, one level later in DOM order and therefore
          guaranteed to paint on top. Without that, real content painted via
          normal flow (order 3) would sit BEHIND these two (order 6) instead
          of above them. */}
      <div className="sidebar-sheen pointer-events-none absolute inset-0" aria-hidden="true" />
      {/* The rail carries its own grain. The shared backdrop paints at z-0 and
          this panel's background is fully opaque above it, so without this the
          sidebar would be the one flat surface left on screen. Same class and
          same token as the backdrop, so both move together. */}
      <div className="bg-grain pointer-events-none absolute inset-0" aria-hidden="true" />

      {/* Collapse control only. The brand moved to the header — two logos on
          one screen is one too many.

          Fixed position, not `mx-auto` (collapsed) vs `ml-auto` (expanded):
          those two auto-margin rules put the button at a different x per
          state — centred in the 64px rail, flush right in the 260px one — so
          it visibly relocated on every toggle. `px-3` is the same in both
          states, so with NO margin utility on the button it simply sits at a
          constant offset from the sidebar's own left edge regardless of
          collapsed/expanded, which is what leaves it visually column-aligned
          with the nav icons below (their collapsed centre and this button's
          fixed position land within ~3px of each other). */}
      <div className="relative flex h-ldHeader shrink-0 items-center border-b border-ld-border px-3">
        <button
          ref={toggleRef}
          type="button"
          onClick={onToggle}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-expanded={!collapsed}
          className="grid h-7 w-7 shrink-0 place-items-center rounded-ldXs text-ld-muted transition-colors hover:bg-ld-elevated hover:text-ld-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ld-accent"
        >
          {collapsed ? (
            <Expand size={16} strokeWidth={1.6} aria-hidden />
          ) : (
            <Collapse size={16} strokeWidth={1.6} aria-hidden />
          )}
        </button>
      </div>

      <nav
        aria-label="Main"
        className="relative flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto p-2"
      >
        <SidebarNav collapsed={collapsed} onNavigate={onNavigate} />
      </nav>
    </div>
  );
}
