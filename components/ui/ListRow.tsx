"use client";

import Link from "next/link";
import type { ReactNode } from "react";

import { Favourites } from "@/lib/icons";

/**
 * One row of the practical list — shared by the dashboard, the library and
 * favourites, so those three cannot drift apart.
 *
 * Layout: mono index · title + meta line · favourite star · date.
 *
 * The star is a real <button> inside the row, not nested in the row's <Link>
 * (a button inside an anchor is invalid HTML and swallows the click). The row
 * link is a stretched overlay instead, which keeps the whole row clickable
 * while leaving the star independently focusable and operable by keyboard.
 *
 * `onToggleFavourite` is optional: the dashboard renders read-only rows, the
 * library renders interactive ones. When absent the star still renders as a
 * state indicator, just not as a control.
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
  onToggleFavourite?: () => void;
  favouritePending?: boolean;
};

export default function ListRow({
  index,
  title,
  href,
  meta,
  date,
  favourite = false,
  onToggleFavourite,
  favouritePending = false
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

      {onToggleFavourite ? (
        <button
          type="button"
          onClick={onToggleFavourite}
          disabled={favouritePending}
          aria-pressed={favourite}
          aria-label={favourite ? `Unfavourite ${title}` : `Favourite ${title}`}
          // relative + z-10 lifts it above the stretched link's ::after.
          className="relative z-10 grid h-7 w-7 shrink-0 place-items-center rounded-ldXs transition-colors hover:bg-ld-surface disabled:opacity-50"
        >
          <Favourites
            size={15}
            strokeWidth={1.6}
            aria-hidden
            className={favourite ? "fill-ld-accent text-ld-accent" : "text-ld-rdFaint"}
          />
        </button>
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
