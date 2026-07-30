"use client";

import Link from "next/link";
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from "react";

/**
 * The two button treatments the redesign uses, and only these two.
 *
 * primary   — accent fill, dark label, arrow suffix. One per view.
 * secondary — text plus an underline. Everything else.
 *
 * The arrow is part of the primary treatment rather than something call sites
 * append, so it cannot drift between "→", "->" and an icon. It is
 * aria-hidden: it is decoration, and a screen reader announcing "arrow" after
 * every action label is noise.
 *
 * The label colour is --ld-on-accent, NOT a fixed dark value. That token flips
 * per theme (white on the light-mode sage, near-black on the lighter dark-mode
 * sage); hardcoding "dark text" would fail AA outright in light mode.
 *
 * Disabled and busy are designed states, not afterthoughts: `busy` keeps the
 * button's width (the label is replaced, not removed) so a form does not
 * reflow mid-submit, and sets aria-busy for assistive tech.
 */
type Variant = "primary" | "secondary";

function classesFor(variant: Variant, disabled: boolean): string {
  const base =
    "inline-flex shrink-0 items-center justify-center gap-2 font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ld-accent focus-visible:ring-offset-2 focus-visible:ring-offset-ld-bg";

  if (variant === "primary") {
    return `${base} rounded-ldSm bg-ld-accent px-5 py-2.5 text-ld13 text-ld-onAccent ${
      disabled ? "cursor-not-allowed opacity-50" : "hover:bg-ld-warm"
    }`;
  }
  return `${base} rounded-ldXs px-1 py-1 text-ld13 text-ld-text2 underline decoration-ld-border underline-offset-4 ${
    disabled ? "cursor-not-allowed opacity-50" : "hover:text-ld-text hover:decoration-ld-accent"
  }`;
}

function Inner({ variant, busy, busyLabel, children }: { variant: Variant; busy?: boolean; busyLabel?: string; children: ReactNode }) {
  return (
    <>
      <span className="truncate">{busy ? (busyLabel ?? "Working…") : children}</span>
      {variant === "primary" && !busy && (
        <span aria-hidden="true" className="translate-y-px">
          →
        </span>
      )}
    </>
  );
}

export function Button({
  variant = "secondary",
  busy = false,
  busyLabel,
  className = "",
  children,
  disabled,
  ...rest
}: {
  variant?: Variant;
  busy?: boolean;
  busyLabel?: string;
  children: ReactNode;
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  const isDisabled = Boolean(disabled) || busy;
  return (
    <button
      className={`${classesFor(variant, isDisabled)} ${className}`}
      disabled={isDisabled}
      aria-busy={busy || undefined}
      {...rest}
    >
      <Inner variant={variant} busy={busy} busyLabel={busyLabel}>
        {children}
      </Inner>
    </button>
  );
}

/** Same two treatments, for navigation rather than action. */
export function ButtonLink({
  variant = "secondary",
  href,
  className = "",
  children,
  ...rest
}: {
  variant?: Variant;
  href: string;
  children: ReactNode;
} & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href">) {
  return (
    <Link href={href} className={`${classesFor(variant, false)} ${className}`} {...rest}>
      <Inner variant={variant}>{children}</Inner>
    </Link>
  );
}
