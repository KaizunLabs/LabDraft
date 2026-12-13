"use client";

import { Suspense } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";

import {
  CREATE_ITEMS,
  WORK_ITEMS,
  BOTTOM_ITEMS,
  isNavItemActive,
  type NavItem
} from "@/components/shell/nav-items";
import { useAuthSession, sessionLabel, type AuthSession } from "@/components/auth/useAuthSession";
import { SignIn, SignOut } from "@/lib/icons";

type ListProps = {
  collapsed: boolean;
  onNavigate?: () => void;
  params: URLSearchParams;
};

function NavItemLink({
  item,
  active,
  collapsed,
  onNavigate
}: {
  item: NavItem;
  active: boolean;
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      prefetch={false}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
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
}

function AuthSidebarBlock({
  session,
  collapsed,
  onNavigate
}: {
  session: AuthSession;
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const { user, ready, signingOut, signOut } = session;

  if (!ready) {
    return <div className="h-9 w-full animate-pulse rounded-ldSm bg-ld-elevated/40" />;
  }

  if (!user) {
    return (
      <Link
        href="/auth/login"
        onClick={onNavigate}
        title="Sign in"
        className={`flex h-9 shrink-0 items-center gap-3 rounded-ldSm text-ld13 font-medium text-ld-text2 transition-colors hover:bg-ld-elevated hover:text-ld-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ld-accent ${
          collapsed ? "justify-center px-0" : "px-3"
        }`}
      >
        <span className="relative flex shrink-0 items-center">
          <SignIn size={17} strokeWidth={1.6} aria-hidden />
        </span>
        {!collapsed && <span className="truncate">Sign in</span>}
      </Link>
    );
  }

  const label = sessionLabel(user);
  const initial = (label[0] ?? "U").toUpperCase();

  if (collapsed) {
    return (
      <div className="flex h-9 w-full items-center justify-center">
        <button
          type="button"
          onClick={signOut}
          disabled={signingOut}
          title={`Signed in as ${label} — Click to sign out`}
          aria-label={`Sign out of ${label}`}
          className="grid h-7 w-7 place-items-center rounded-full bg-ld-accent/15 text-ld11 font-bold text-ld-accent transition-colors hover:bg-ld-danger/20 hover:text-ld-danger focus-visible:outline-none"
        >
          {initial}
        </button>
      </div>
    );
  }

  return (
    <div className="flex h-10 w-full items-center justify-between gap-2 rounded-ldSm border border-ld-border/60 bg-ld-elevated/40 px-2.5 py-1">
      <Link
        href="/dashboard/settings"
        onClick={onNavigate}
        title="View Settings"
        className="flex min-w-0 flex-1 items-center gap-2.5 text-left focus-visible:outline-none"
      >
        <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-ld-accent/15 text-ld10 font-bold text-ld-accent">
          {initial}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-ld12 font-medium text-ld-text leading-tight">{label}</p>
          <p className="truncate text-[10px] text-ld-rdFaint leading-tight">Student Account</p>
        </div>
      </Link>

      <button
        type="button"
        onClick={signOut}
        disabled={signingOut}
        title="Sign out"
        aria-label={`Sign out of ${label}`}
        className="grid h-7 w-7 shrink-0 place-items-center rounded-ldXs text-ld-muted transition-colors hover:bg-ld-elevated hover:text-ld-text disabled:opacity-50"
      >
        <SignOut size={15} strokeWidth={1.6} aria-hidden />
      </button>
    </div>
  );
}

function NavLinks({ collapsed, onNavigate, params }: ListProps) {
  const pathname = usePathname() ?? "/";
  // Resolved once here and passed down to AuthSidebarBlock, rather than each
  // calling useAuthSession() independently — one cookie probe / getUser()
  // call per render instead of two.
  const session = useAuthSession();
  // Signed-out visitors must not see links that dead-end at a login wall.
  // Treated the same as "not yet resolved": the common case is signed-out,
  // so defaulting to hidden avoids a flash of items that immediately vanish.
  const showWorkItems = session.ready && Boolean(session.user);

  return (
    <div className="flex h-full min-h-0 w-full flex-col justify-between">
      {/* Top Scrollable Group */}
      <div className="flex flex-col gap-4 overflow-y-auto">
        {/* Group 1: CREATE */}
        <div>
          {!collapsed ? (
            <div className="px-3 pb-1.5 pt-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-ld-rdLabel">
              CREATE
            </div>
          ) : (
            <div className="my-1 h-px w-full bg-ld-border/40" />
          )}
          <div className="flex flex-col gap-0.5">
            {CREATE_ITEMS.map((item) => (
              <NavItemLink
                key={item.label}
                item={item}
                active={isNavItemActive(item, pathname, params)}
                collapsed={collapsed}
                onNavigate={onNavigate}
              />
            ))}
          </div>
        </div>

        {/* Group 2: YOUR WORK — signed-in only, see showWorkItems above */}
        {showWorkItems && (
          <div>
            {!collapsed ? (
              <div className="px-3 pb-1.5 pt-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-ld-rdLabel">
                YOUR WORK
              </div>
            ) : (
              <div className="my-1.5 h-px w-full bg-ld-border/40" />
            )}
            <div className="flex flex-col gap-0.5">
              {WORK_ITEMS.map((item) => (
                <NavItemLink
                  key={item.label}
                  item={item}
                  active={isNavItemActive(item, pathname, params)}
                  collapsed={collapsed}
                  onNavigate={onNavigate}
                />
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Group 3: BOTTOM ANCHORED SECTION */}
      <div className="mt-auto flex shrink-0 flex-col gap-2 pt-3 border-t border-ld-border/50">
        {!collapsed && (
          <div className="px-3 pb-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-ld-rdLabel">
            MORE
          </div>
        )}
        <div className="flex flex-col gap-0.5">
          {BOTTOM_ITEMS.map((item) => (
            <NavItemLink
              key={item.label}
              item={item}
              active={isNavItemActive(item, pathname, params)}
              collapsed={collapsed}
              onNavigate={onNavigate}
            />
          ))}
        </div>

        {/* Auth / Account block pinned at bottom */}
        <div className="pt-2">
          <AuthSidebarBlock session={session} collapsed={collapsed} onNavigate={onNavigate} />
        </div>
      </div>
    </div>
  );
}

function NavLinksWithParams(props: Omit<ListProps, "params">) {
  const searchParams = useSearchParams();
  return <NavLinks {...props} params={new URLSearchParams(searchParams?.toString() ?? "")} />;
}

export default function SidebarNav(props: Omit<ListProps, "params">) {
  return (
    <Suspense fallback={<NavLinks {...props} params={new URLSearchParams()} />}>
      <NavLinksWithParams {...props} />
    </Suspense>
  );
}

