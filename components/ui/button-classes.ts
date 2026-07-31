/**
 * The two button treatments, as classes.
 *
 * Shared by Button.tsx (client, takes onClick and a busy state) and
 * ButtonLink.tsx (server-capable, just an anchor). They live in separate
 * modules so a server page can render a link without importing a client
 * boundary — but the styling has to stay identical, so it is defined once
 * here.
 *
 * The label colour is --ld-on-accent, NOT a fixed dark value. That token flips
 * per theme (white on the light-mode sage, near-black on the lighter dark-mode
 * sage); hardcoding "dark text" would fail AA outright in light mode.
 */
export type ButtonVariant = "primary" | "secondary";

export function buttonClasses(variant: ButtonVariant, disabled: boolean): string {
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
