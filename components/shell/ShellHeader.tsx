"use client";

import GlobalSearch from "@/components/GlobalSearch";
import ThemeToggle from "@/components/ThemeToggle";
import { Expand } from "@/lib/icons";

type Props = {
  /** Opens the overlay drawer. Rendered only below md. */
  onOpenDrawer: () => void;
};

/**
 * The fixed top header — identical geometry on every route.
 *
 * The reason routes used to "visually break" when navigating is that each page
 * mounted its own navbar (12 call sites) and three added a second `<header>` on
 * top, so the bar's height and contents changed per route. This renders once,
 * in the shell.
 *
 * Every slot has a RESERVED width, and the row is a fixed `h-ldHeader`. Nothing
 * here is sized by its content, so switching routes cannot reflow the bar — the
 * search trigger holds its width whether or not a route mounts anything else,
 * and the right-hand cluster is a fixed track.
 *
 * GlobalSearch is moved in verbatim; its Ctrl/Cmd+K binding is registered
 * inside that component and is untouched by this refactor.
 */
export default function ShellHeader({ onOpenDrawer }: Props) {
  return (
    <header className="flex h-ldHeader shrink-0 items-center gap-3 border-b border-ld-border bg-ld-bg/80 px-4 backdrop-blur-sm">
      {/* Drawer trigger: below md only, where the sidebar is an overlay. */}
      <button
        type="button"
        onClick={onOpenDrawer}
        aria-label="Open navigation"
        className="grid h-8 w-8 shrink-0 place-items-center rounded-ldXs text-ld-muted transition-colors hover:bg-ld-elevated hover:text-ld-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ld-accent md:hidden"
      >
        <Expand size={17} strokeWidth={1.6} aria-hidden />
      </button>

      {/* Search: fixed max track so the bar's geometry is route-independent. */}
      <div className="min-w-0 flex-1">
        <div className="max-w-[420px]">
          <GlobalSearch />
        </div>
      </div>

      {/* Right cluster: fixed-width so a route mounting nothing here still
          leaves the bar identical. ThemeToggle owns the circular-reveal view
          transition; it is mounted unchanged. */}
      <div className="flex h-8 w-8 shrink-0 items-center justify-end">
        <ThemeToggle />
      </div>
    </header>
  );
}
