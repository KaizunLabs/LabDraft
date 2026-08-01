"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import GlobalSearch from "@/components/GlobalSearch";
import LabDraftLogo from "@/components/LabDraftLogo";
import ThemeToggle from "@/components/ThemeToggle";
import ButtonLink from "@/components/ui/ButtonLink";
import HeaderAuthLink from "@/components/shell/HeaderAuthLink";
import { Expand } from "@/lib/icons";
import { buildCodeStudioHref, buildProgrammingHref } from "@/lib/search-index";

type Props = {
  /** Opens the overlay drawer. Rendered only below md. */
  onOpenDrawer: () => void;
};

/**
 * The fixed top header — identical geometry on every route.
 *
 * Layout, left to right: logo + wordmark, primary nav, search with its ⌘K
 * hint, Sign in, theme toggle, and the "Start drafting" primary.
 *
 * The theme toggle sits between Sign in and the primary button. That is the
 * conventional slot for a utility control — after the session affordance,
 * before the call to action — and it keeps the primary button hard against
 * the right edge where it reads as the terminal action.
 *
 * Route-independence is the rule this header exists to enforce: every slot has
 * a reserved size and nothing is sized by its content. The nav is a fixed
 * track, the search sits in a max-width box, Sign in reserves its width while
 * the session resolves, and the toggle and primary are fixed. Switching routes
 * cannot change the bar's height or the position of anything in it.
 *
 * The sidebar deliberately no longer carries the logo, the wordmark, these
 * three destinations, or Sign in — they live here now, and duplicating them
 * would put two of each on screen.
 */

/** The three primary destinations, matching the design reference. */
const NAV = [
  { label: "Lab Manual", href: buildProgrammingHref({}), match: "/practical" },
  { label: "Code Studio", href: buildCodeStudioHref({}), match: "/code-studio" },
  { label: "Changelog", href: "/changelog", match: "/changelog" }
];

export default function ShellHeader({ onOpenDrawer }: Props) {
  const pathname = usePathname() ?? "/";

  return (
    <header className="flex h-ldHeader shrink-0 items-center gap-4 border-b border-ld-border bg-ld-bg/80 px-4 backdrop-blur-sm">
      {/* Drawer trigger: below md only, where the sidebar is an overlay. */}
      <button
        type="button"
        onClick={onOpenDrawer}
        aria-label="Open navigation"
        className="grid h-8 w-8 shrink-0 place-items-center rounded-ldXs text-ld-muted transition-colors hover:bg-ld-elevated hover:text-ld-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ld-accent md:hidden"
      >
        <Expand size={17} strokeWidth={1.6} aria-hidden />
      </button>

      {/* Brand */}
      <Link
        href="/"
        className="flex shrink-0 items-center gap-2.5 rounded-ldXs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ld-accent"
      >
        <LabDraftLogo className="h-[22px] w-[22px] shrink-0" />
        <span className="hidden font-display text-ld15 font-bold tracking-[-0.01em] text-ld-text sm:inline">
          LabDraft
        </span>
      </Link>

      {/* Primary nav. Hidden below lg, where the sidebar drawer covers it. */}
      <nav aria-label="Primary" className="hidden shrink-0 items-center gap-7 lg:flex">
        {NAV.map((item) => {
          const active = pathname === item.match || pathname.startsWith(`${item.match}/`);
          return (
            <Link
              key={item.label}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`text-ld13 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ld-accent ${
                active ? "text-ld-text" : "text-ld-text2 hover:text-ld-text"
              }`}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>

      {/* Search. flex-1 absorbs the slack so everything after it stays pinned
          right; the inner box caps its width so the trigger is the same size
          on every route. */}
      <div className="flex min-w-0 flex-1 justify-end">
        <div className="w-full max-w-[260px]">
          <GlobalSearch />
        </div>
      </div>

      {/* Sign in / account. Reserves its width while the session resolves so
          the two controls to its right never shift. */}
      <div className="hidden h-8 shrink-0 items-center justify-end sm:flex">
        <HeaderAuthLink />
      </div>

      {/* Theme toggle — same component and circular-reveal transition as
          before, only repositioned and sized to the header's icon treatment. */}
      <div className="flex h-8 w-8 shrink-0 items-center justify-center">
        <ThemeToggle />
      </div>

      {/* Primary action, hard against the right edge. */}
      <ButtonLink variant="primary" href="/practical" className="hidden shrink-0 sm:inline-flex">
        Start drafting
      </ButtonLink>
    </header>
  );
}
