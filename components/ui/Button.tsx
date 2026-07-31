"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";

import { buttonClasses, type ButtonVariant } from "@/components/ui/button-classes";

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
 * Disabled and busy are designed states, not afterthoughts: `busy` keeps the
 * button's width (the label is replaced, not removed) so a form does not
 * reflow mid-submit, and sets aria-busy for assistive tech.
 *
 * For navigation use ButtonLink, which is server-capable — see
 * button-classes.ts for why the styling is shared rather than duplicated.
 */
export function Button({
  variant = "secondary",
  busy = false,
  busyLabel,
  className = "",
  children,
  disabled,
  ...rest
}: {
  variant?: ButtonVariant;
  busy?: boolean;
  busyLabel?: string;
  children: ReactNode;
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  const isDisabled = Boolean(disabled) || busy;

  return (
    <button
      className={`${buttonClasses(variant, isDisabled)} ${className}`}
      disabled={isDisabled}
      aria-busy={busy || undefined}
      {...rest}
    >
      <span className="truncate">{busy ? (busyLabel ?? "Working…") : children}</span>
      {variant === "primary" && !busy && (
        <span aria-hidden="true" className="translate-y-px">
          →
        </span>
      )}
    </button>
  );
}
