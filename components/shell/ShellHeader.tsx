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
 * The top header — identical geometry on every route.
 *
 * THREE ZONES, not a flat strip. The bar is a `1fr auto 1fr` grid:
 *
 *   [ brand │ nav ]        [ search ]        [ session · theme │ CTA ]
 *
 * The grid is what makes the search geometrically centred rather than
 * approximately so. Equal `1fr` tracks either side split the remaining space
 * evenly no matter how wide the brand or action clusters are, so the search
 * box sits on the header's true centre line on every route — where the old
 * flat flex row let it drift with the width of whatever sat beside it.
 *
 * Grouping does the rest of the work. Within a zone, related controls sit
 * close (gap-2/gap-3) and unrelated ones are separated by a hairline rule, so
 * the eye reads three clusters instead of seven equally-spaced items. The
 * session control and the theme toggle are utilities and group together; the
 * primary CTA is separated from them by a rule and sits hard against the right
 * edge, where it reads as the terminal action.
 *
 * Route-independence is the rule this header exists to enforce. Both `1fr`
 * tracks carry `min-w-0` so an unusually wide cluster clips rather than
 * pushing the centre off-axis; the active nav item changes colour and fill but
 * never padding or weight, so it cannot resize its own slot; and the session
 * control reserves its width while the session resolves. Switching routes
 * cannot change the bar's height or the position of anything in it.
 *
 * The sidebar deliberately no longer carries the logo, the wordmark, these
 * destinations, or Sign in — they live here now, and duplicating them would
 * put two of each on screen.
 */

/**
 * The primary destinations: the product's two actual modes.
 *
 * Changelog used to sit here as a third item and was removed. It is a
 * low-frequency, after-the-fact destination, it is already linked from the
 * footer, and giving it equal billing with the two things people come here to
 * DO diluted both. Dropping it also buys the horizontal room the three-zone
 * layout needs at 1280px.
 */
const NAV = [
  { label: "Lab Manual", href: buildProgrammingHref({}), match: "/practical" },
  { label: "Code Studio", href: buildCodeStudioHref({}), match: "/code-studio" },
  { label: "Plans", href: "/pricing", match: "/pricing" }
];

/** Hairline separating two groups inside a zone. */
function ZoneRule({ className = "" }: { className?: string }) {
  return <span aria-hidden className={`h-4 w-px shrink-0 bg-ld-border ${className}`.trim()} />;
}

export default function ShellHeader({ onOpenDrawer }: Props) {
  const pathname = usePathname() ?? "/";

  return (
    <header className="grid h-ldHeader shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-3 border-b border-ld-border bg-ld-bg/80 px-4 backdrop-blur-sm">
      {/* ── Zone 1: brand + navigation ───────────────────────────────── */}
      <div className="flex min-w-0 items-center gap-3">
        {/* Drawer trigger: below md only, where the sidebar is an overlay. */}
        <button
          type="button"
          onClick={onOpenDrawer}
          aria-label="Open navigation"
          className="grid h-8 w-8 shrink-0 place-items-center rounded-ldXs text-ld-muted transition-colors hover:bg-ld-elevated hover:text-ld-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ld-accent md:hidden"
        >
          <Expand size={17} strokeWidth={1.6} aria-hidden />
        </button>

        <Link
          href="/"
          prefetch={false}
          className="flex shrink-0 items-center gap-2.5 rounded-ldXs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ld-accent"
        >
          <LabDraftLogo className="h-[22px] w-[22px] shrink-0" />
          <span className="hidden font-display text-ld15 font-bold tracking-[-0.01em] text-ld-text sm:inline">
            LabDraft
          </span>
        </Link>

        <ZoneRule className="hidden lg:block" />

        {/* Primary nav. Hidden below lg, where the drawer covers it.
            The active item takes a filled pill rather than only a colour
            change — a clearer "you are here" at a glance. Padding is identical
            in both states, so an item can never resize its own slot. */}
        <nav aria-label="Primary" className="hidden min-w-0 items-center gap-1 lg:flex">
          {NAV.map((item) => {
            const active = pathname === item.match || pathname.startsWith(`${item.match}/`);
            return (
              <Link
                key={item.label}
                href={item.href}
                prefetch={false}
                aria-current={active ? "page" : undefined}
                className={`whitespace-nowrap rounded-ldXs px-2.5 py-1.5 text-ld13 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ld-accent ${
                  active
                    ? "bg-ld-elevated font-medium text-ld-text"
                    : "text-ld-text2 hover:bg-ld-elevated hover:text-ld-text"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </div>

      {/* ── Zone 2: search, on the header's true centre line ──────────
          An `auto` track between two equal `1fr` tracks is centred by
          construction, whatever the zones either side happen to contain. The
          trigger degrades to icon-only below 768px on its own (see
          .nav-search-trigger), so nothing truncates or wraps. */}
      <div className="flex justify-center md:w-[248px]">
        <GlobalSearch className="w-full" />
      </div>

      {/* ── Zone 3: actions ──────────────────────────────────────────
          Session and theme are utilities and sit together; the rule separates
          them from the CTA so the primary reads as its own terminal action
          rather than the last of five equal items. */}
      <div className="flex min-w-0 items-center justify-end gap-2">
        {/* Reserves its width while the session resolves so nothing to its
            right shifts once it lands. */}
        <div className="hidden h-8 shrink-0 items-center justify-end lg:flex">
          <HeaderAuthLink />
        </div>

        {/* Same component and circular-reveal transition as before — only the
            trigger's position and sizing changed. */}
        <div className="flex h-8 w-8 shrink-0 items-center justify-center">
          <ThemeToggle />
        </div>

        <ZoneRule className="mx-1 hidden lg:block" />

        <ButtonLink variant="primary" href="/practical" prefetch={false} className="hidden shrink-0 lg:inline-flex">
          Start drafting
        </ButtonLink>
      </div>
    </header>
  );
}
