import Link from "next/link";
import type { ReactNode } from "react";

import { Favourites } from "@/lib/icons";

/**
 * One row of the practical list — shared by the dashboard, the library and
 * favourites, so those three cannot drift apart.
 *
 * Layout: mono index · title + meta line · favourite star · date.
 *
 * The row link is a stretched ::after overlay rather than an element wrapping
 * the whole row. That is what lets `actions` sit beside it: a <button> or
 * <form> nested inside an <a> is invalid HTML and swallows the click, so the
 * controls are siblings lifted above the overlay with z-index instead.
 *
 * Server Component. Both consumers drive mutations server-side — the library
 * through Server Action <form>s passed in via `actions`, the dashboard not at
 * all — so this needs no client JavaScript. Keeping it that way is what lets
 * /dashboard stay at ~0 kB of route JS.
 */
export type ListRowProps = {
  /** 1-based position, rendered mono. */
  index: number;
  title: string;
  href: string;
  /** Secondary line — subject, language, version count. */
  meta?: ReactNode;
  /** Right-aligned date, already formatted by the caller. */
  date?: string;
  favourite?: boolean;
  /**
   * Row controls, rendered in place of the built-in star.
   *
   * The library and trash views drive favourite/restore/delete through Server
   * Action <form>s so they work with JavaScript disabled; a click callback
   * cannot express that. They pass their forms here rather than growing their
   * own row markup, which is how these three views drifted apart before.
   */
  actions?: ReactNode;
};

export default function ListRow({
  index,
  title,
  href,
  meta,
  date,
  favourite = false,
  actions
}: ListRowProps) {
  return (
    <div className="group relative flex items-center gap-4 border-b border-ld-border py-3.5 transition-colors last:border-b-0 hover:bg-ld-elevated/40">
      <span
        aria-hidden="true"
        className="w-6 shrink-0 text-right font-mono text-ld10 tabular-nums text-ld-rdFaint"
      >
        {String(index).padStart(2, "0")}
      </span>

      <div className="min-w-0 flex-1">
        {/* Stretched link: covers the row without wrapping the star. */}
        <Link
          href={href}
          className="after:absolute after:inset-0 after:content-[''] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ld-accent"
        >
          <span className="block truncate text-ld13 text-ld-text">{title}</span>
        </Link>
        {meta && (
          <span className="mt-0.5 block truncate font-mono text-ld10 uppercase tracking-ldEyebrow text-ld-rdFaint">
            {meta}
          </span>
        )}
      </div>

      {actions ? (
        // relative + z-10 lifts these above the stretched link's ::after so
        // they remain clickable and focusable.
        <div className="relative z-10 flex shrink-0 items-center gap-1">{actions}</div>
      ) : (
        favourite && (
          <Favourites
            size={15}
            strokeWidth={1.6}
            aria-hidden
            className="shrink-0 fill-ld-accent text-ld-accent"
          />
        )
      )}

      {date && (
        <span className="hidden w-24 shrink-0 text-right font-mono text-ld10 uppercase tracking-ldEyebrow text-ld-rdFaint sm:block">
          {date}
        </span>
      )}
    </div>
  );
}

/**
 * Empty state for a list. Designed rather than a bare sentence: it names why
 * the list is empty and offers the one action that fixes it.
 */
export function ListEmpty({
  message,
  action
}: {
  message: string;
  action?: { href: string; label: string };
}) {
  return (
    <div className="border-t border-ld-border py-12 text-center">
      <p className="text-ld13 text-ld-text2">{message}</p>
      {action && (
        <Link
          href={action.href}
          className="mt-3 inline-block text-ld13 text-ld-accent underline underline-offset-4 hover:text-ld-text"
        >
          {action.label}
        </Link>
      )}
    </div>
  );
}

/** Skeleton rows, matching ListRow's height so a load does not shift layout. */
export function ListSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div aria-hidden="true">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-4 border-b border-ld-border py-3.5">
          <div className="h-2 w-6 shrink-0 rounded-ldXs bg-ld-elevated" />
          <div className="min-w-0 flex-1 space-y-2">
            <div className="h-2.5 w-1/2 rounded-ldXs bg-ld-elevated" />
            <div className="h-2 w-1/4 rounded-ldXs bg-ld-elevated" />
          </div>
        </div>
      ))}
    </div>
  );
}
