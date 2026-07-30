"use client";

import Link from "next/link";

import LabDraftLogo from "@/components/LabDraftLogo";
import SidebarAuthBlock from "@/components/shell/SidebarAuthBlock";
import SidebarNav from "@/components/shell/SidebarNav";
import { Collapse, Expand } from "@/lib/icons";

type Props = {
  collapsed: boolean;
  onToggle: () => void;
  /** Closes the mobile drawer after navigating. No-op on desktop. */
  onNavigate?: () => void;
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
export default function Sidebar({ collapsed, onToggle, onNavigate }: Props) {
  return (
    <div className="flex h-full w-full min-w-0 flex-col overflow-hidden border-r border-ld-border bg-ld-inset">
      {/* Brand + collapse control. Fixed height so it lines up with the header
          bar across the content column. */}
      <div className="flex h-ldHeader shrink-0 items-center gap-2 border-b border-ld-border px-3">
        <Link
          href="/"
          onClick={onNavigate}
          className="flex min-w-0 items-center gap-2 rounded-ldXs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ld-accent"
        >
          {/* data-nav-brand-* is a DOM contract, not decoration:
              HomeScrollContext flies a clone of the hero's brand into these
              exact elements on navigation away from home. They lived on the
              old MainNavbar; without them here the flight silently becomes a
              no-op (the code null-guards, so it degrades rather than throws). */}
          <span data-nav-brand-logo className="inline-flex shrink-0">
            <LabDraftLogo className="h-[22px] w-[22px]" />
          </span>
          {!collapsed && (
            <span
              data-nav-brand-text
              className="truncate font-display text-ld15 font-bold tracking-[-0.01em] text-ld-text"
            >
              LabDraft
            </span>
          )}
        </Link>
        {!collapsed && (
          <button
            type="button"
            onClick={onToggle}
            aria-label="Collapse sidebar"
            aria-expanded={!collapsed}
            className="ml-auto grid h-7 w-7 shrink-0 place-items-center rounded-ldXs text-ld-muted transition-colors hover:bg-ld-elevated hover:text-ld-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ld-accent"
          >
            <Collapse size={16} strokeWidth={1.6} aria-hidden />
          </button>
        )}
      </div>

      {/* Expand control, shown only while collapsed — the collapse button's slot
          is taken by the centred logo at rail width. */}
      {collapsed && (
        <button
          type="button"
          onClick={onToggle}
          aria-label="Expand sidebar"
          aria-expanded={!collapsed}
          className="mx-auto mt-2 grid h-7 w-7 shrink-0 place-items-center rounded-ldXs text-ld-muted transition-colors hover:bg-ld-elevated hover:text-ld-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ld-accent"
        >
          <Expand size={16} strokeWidth={1.6} aria-hidden />
        </button>
      )}

      <nav aria-label="Main" className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto p-2">
        <SidebarNav collapsed={collapsed} onNavigate={onNavigate} />
      </nav>

      <div className="shrink-0 border-t border-ld-border p-2">
        <SidebarAuthBlock collapsed={collapsed} />
      </div>
    </div>
  );
}
