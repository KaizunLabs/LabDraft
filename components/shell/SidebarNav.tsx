"use client";

import { Suspense } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";

import { NAV_ITEMS, isNavItemActive } from "@/components/shell/nav-items";

type ListProps = {
  collapsed: boolean;
  onNavigate?: () => void;
  params: URLSearchParams;
};

/**
 * Presentational nav list. Takes `params` rather than reading them, so it can
 * be rendered both inside and outside a Suspense boundary (see below).
 */
function NavLinks({ collapsed, onNavigate, params }: ListProps) {
  const pathname = usePathname() ?? "/";

  return (
    <>
      {NAV_ITEMS.map((item) => {
        const active = isNavItemActive(item, pathname, params);
        const Icon = item.icon;
        return (
          <Link
            key={item.label}
            href={item.href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            // `title` is the tooltip on the collapsed rail. Native rather than
            // a custom popover so it works without JS and cannot be clipped by
            // the rail's overflow.
            title={collapsed ? item.label : undefined}
            className={`flex h-9 shrink-0 items-center gap-3 rounded-ldSm text-ld13 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ld-accent ${
              collapsed ? "justify-center px-0" : "px-3"
            } ${
              active
                ? "bg-ld-elevated font-medium text-ld-text"
                : "text-ld-text2 hover:bg-ld-elevated hover:text-ld-text"
            }`}
          >
            <span className="relative flex shrink-0 items-center">
              <Icon size={17} strokeWidth={1.6} aria-hidden />
              {/* Active marker: a hairline bar on the rail edge — the one
                  active cue that survives collapsing to icon-only. */}
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute -left-3 h-4 w-[2px] rounded-ldPill bg-ld-accent"
                />
              )}
            </span>
            {!collapsed && <span className="truncate">{item.label}</span>}
          </Link>
        );
      })}
    </>
  );
}

function NavLinksWithParams(props: Omit<ListProps, "params">) {
  const searchParams = useSearchParams();
  // useSearchParams() returns ReadonlyURLSearchParams; isNavItemActive only
  // reads, but its signature wants the mutable type.
  return <NavLinks {...props} params={new URLSearchParams(searchParams?.toString() ?? "")} />;
}

/**
 * The sidebar's nav list, with the Suspense boundary Next requires.
 *
 * The shell is mounted in the root layout, so anything it calls runs on every
 * route — and `useSearchParams()` in a statically-rendered route triggers a CSR
 * bailout unless it sits under Suspense. Without this boundary the build fails
 * to prerender all ten static pages ("useSearchParams() should be wrapped in a
 * suspense boundary").
 *
 * The fallback renders the SAME list with empty params, so the sidebar is fully
 * present and navigable in the prerendered HTML; only the Library-vs-Favourites
 * distinction (which is carried by ?favorites=true) resolves on hydration.
 * Query-derived active state is a refinement, not the nav itself.
 */
export default function SidebarNav(props: Omit<ListProps, "params">) {
  return (
    <Suspense fallback={<NavLinks {...props} params={new URLSearchParams()} />}>
      <NavLinksWithParams {...props} />
    </Suspense>
  );
}
