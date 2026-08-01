"use client";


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
    <div className="relative flex h-full w-full min-w-0 flex-col overflow-hidden border-r border-ld-border bg-ld-inset">
      {/* The rail carries its own grain. The shared backdrop paints at z-0 and
          this panel's background is fully opaque above it, so without this the
          sidebar would be the one flat surface left on screen. Same class and
          same token as the backdrop, so both move together. */}
      <div className="bg-grain pointer-events-none absolute inset-0" aria-hidden="true" />

      {/* Collapse control only. The brand moved to the header — two logos on
          one screen is one too many. */}
      <div className="flex h-ldHeader shrink-0 items-center border-b border-ld-border px-3">
        <button
          type="button"
          onClick={onToggle}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-expanded={!collapsed}
          className={`grid h-7 w-7 shrink-0 place-items-center rounded-ldXs text-ld-muted transition-colors hover:bg-ld-elevated hover:text-ld-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ld-accent ${
            collapsed ? "mx-auto" : "ml-auto"
          }`}
        >
          {collapsed ? (
            <Expand size={16} strokeWidth={1.6} aria-hidden />
          ) : (
            <Collapse size={16} strokeWidth={1.6} aria-hidden />
          )}
        </button>
      </div>

      <nav aria-label="Main" className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto p-2">
        <SidebarNav collapsed={collapsed} onNavigate={onNavigate} />
      </nav>

    </div>
  );
}
