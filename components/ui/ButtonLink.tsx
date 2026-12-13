import Link from "next/link";
import type { AnchorHTMLAttributes, ReactNode } from "react";

import { buttonClasses, type ButtonVariant } from "@/components/ui/button-classes";

/**
 * The button treatments, for navigation rather than action.
 *
 * Deliberately in its own module WITHOUT "use client". Button.tsx must be a
 * client component (it takes onClick and renders a busy state), and a server
 * page importing it would pull that boundary in for what is really an anchor.
 * /dashboard and /dashboard/practicals render this from the server, so keeping
 * it server-capable is what holds those routes near 0 kB of route JS.
 *
 * Shares its classes with Button through button-classes.ts so the two cannot
 * drift.
 */
export default function ButtonLink({
  variant = "secondary",
  href,
  className = "",
  children,
  ...rest
}: {
  variant?: ButtonVariant;
  href: string;
  prefetch?: boolean;
  children: ReactNode;
} & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href">) {
  return (
    <Link href={href} className={`${buttonClasses(variant, false)} ${className}`} {...rest}>
      <span className="truncate">{children}</span>
      {variant === "primary" && (
        <span aria-hidden="true" className="translate-y-px">
          →
        </span>
      )}
    </Link>
  );
}
