import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}"
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-inter)", "system-ui", "sans-serif"],
        display: ["var(--font-display)", "var(--font-inter)", "system-ui", "sans-serif"],
        /* Overrides Tailwind's default mono stack. The redesign uses IBM Plex
           Mono for every eyebrow, field label, figure and timestamp, so
           `font-mono` has to resolve to it rather than to ui-monospace. */
        mono: ["var(--font-mono)", "ui-monospace", "SFMono-Regular", "Menlo", "monospace"]
      },
      colors: {
        ld: {
          /* Redesign theme — RGB triplets defined in globals.css for :root
             (light paper) and [data-theme="dark"] (warm olive base). */
          bg: "rgb(var(--ld-bg) / <alpha-value>)",
          surface: "rgb(var(--ld-surface) / <alpha-value>)",
          elevated: "rgb(var(--ld-elevated) / <alpha-value>)",
          inset: "rgb(var(--ld-inset-bg) / <alpha-value>)",
          border: "rgb(var(--ld-border) / <alpha-value>)",
          borderFocus: "rgb(var(--ld-border-focus) / <alpha-value>)",
          text: "rgb(var(--ld-text) / <alpha-value>)",
          text2: "rgb(var(--ld-text2) / <alpha-value>)",
          muted: "rgb(var(--ld-muted) / <alpha-value>)",
          accent: "rgb(var(--ld-accent) / <alpha-value>)",
          secondary: "rgb(var(--ld-secondary) / <alpha-value>)",
          warm: "rgb(var(--ld-warm) / <alpha-value>)",
          /* Status. `warm` is a decorative tint and must not be used for
             error text — see globals.css. */
          danger: "rgb(var(--ld-danger) / <alpha-value>)",
          success: "rgb(var(--ld-success) / <alpha-value>)",
          /* Text/icon colour for an accent-FILLED surface. Theme-dependent:
             white on light-mode sage, near-black on dark-mode sage. */
          onAccent: "rgb(var(--ld-on-accent) / <alpha-value>)",
          btnPrimary: "rgb(var(--ld-btn-primary-bg) / <alpha-value>)",
          btnPrimaryFg: "rgb(var(--ld-btn-primary-fg) / <alpha-value>)",
          btnPrimaryHover: "rgb(var(--ld-btn-primary-hover) / <alpha-value>)",
          /* Dim UI text tiers (theme-flipped). */
          rdLabel: "rgb(var(--ld-rd-label) / <alpha-value>)",
          rdFaint: "rgb(var(--ld-rd-faint) / <alpha-value>)",
          /* Document preview. Cream paper in BOTH themes — see globals.css. */
          paper: "rgb(var(--ld-rd-paper) / <alpha-value>)",
          paperInk: "rgb(var(--ld-rd-paper-ink) / <alpha-value>)",
          paperBody: "rgb(var(--ld-rd-paper-body) / <alpha-value>)",
          paperRule: "rgb(var(--ld-rd-paper-rule) / <alpha-value>)",
          paperLabel: "rgb(var(--ld-rd-paper-label) / <alpha-value>)",
          paperMuted: "rgb(var(--ld-rd-paper-muted) / <alpha-value>)",
          paperSkeleton: "rgb(var(--ld-rd-paper-skeleton) / <alpha-value>)",
          codeBg: "rgb(var(--ld-rd-code-bg) / <alpha-value>)",
          codeFg: "rgb(var(--ld-rd-code-fg) / <alpha-value>)",
          /* Code Studio's simulated IDE. Fixed-dark in both themes — an
             editor that turned light in light mode would stop reading as
             one. See globals.css. */
          ideBg: "rgb(var(--ld-ide-bg) / <alpha-value>)",
          ideText: "rgb(var(--ld-ide-text) / <alpha-value>)",
          ideMuted: "rgb(var(--ld-ide-muted) / <alpha-value>)",
          ideDim: "rgb(var(--ld-ide-dim) / <alpha-value>)",
          ideBorder: "rgb(var(--ld-ide-border) / <alpha-value>)",
          ideBorderHover: "rgb(var(--ld-ide-border-hover) / <alpha-value>)"
        }
      },
      /* Consolidates the 12 distinct arbitrary radii the audit found into six
         steps, driven off globals.css. `ldPill` is the single canonical pill,
         replacing the 50px / 999px / 9999px spellings that coexisted. */
      borderRadius: {
        ldXs: "var(--ld-radius-xs)",
        ldSm: "var(--ld-radius-sm)",
        ldMd: "var(--ld-radius-md)",
        ldLg: "var(--ld-radius-lg)",
        ldXl: "var(--ld-radius-xl)",
        ldPill: "var(--ld-radius-pill)"
      },
      /* Named steps for the 15 distinct arbitrary font sizes the audit found.
         Deliberately additive: Tailwind's own text-xs..text-9xl scale (348
         usages across 8 steps) is untouched. These cover the sub-14px UI
         sizes the default scale has no step for, which is why they were all
         written as text-[Npx]. */
      fontSize: {
        ld10: ["10px", { lineHeight: "1.4" }],
        ld11: ["11px", { lineHeight: "1.45" }],
        ld12: ["12px", { lineHeight: "1.5" }],
        ld13: ["13px", { lineHeight: "1.5" }],
        ld15: ["15px", { lineHeight: "1.55" }],
        ld17: ["17px", { lineHeight: "1.5" }],
        /* Fluid display sizes. These are clamps rather than fixed steps
           because the reference's headline is sized against the viewport, and
           a fixed px value would either overflow on mobile or look timid on a
           wide screen. Named here so pages do not each invent their own
           clamp() in an arbitrary bracket. */
        ldDisplay: ["clamp(2.75rem, 5.1vw, 4.875rem)", { lineHeight: "0.98", letterSpacing: "-0.038em" }],
        ldTitle: ["clamp(1.75rem, 3.2vw, 2.5rem)", { lineHeight: "1.08", letterSpacing: "-0.028em" }],
        ldLead: ["1.0625rem", { lineHeight: "1.62", letterSpacing: "-0.005em" }]
      },
      /* Shell geometry, referenced by AppShell so the sidebar widths and the
         header height exist in exactly one place. */
      spacing: {
        ldSidebar: "260px",
        ldSidebarCollapsed: "64px",
        ldHeader: "56px"
      },
      /* The redesign's mono treatment (eyebrows, field labels, section headers,
         timestamps) is defined as much by its tracking as its size, so the two
         steps it uses are named here rather than written as tracking-[0.12em]
         at each call site. */
      letterSpacing: {
        ldEyebrow: "0.12em",
        ldLabel: "0.16em"
      },
      transitionTimingFunction: {
        ldShell: "cubic-bezier(0.4, 0, 0.2, 1)"
      },
      boxShadow: {
        /* Driven off --ld-shadow so the tint follows the theme, rather than
           the hardcoded copper rgba these replace. */
        ldSoft:
          "0 1px 2px rgb(var(--ld-shadow) / 0.05), 0 4px 16px rgb(var(--ld-shadow) / 0.06)",
        ldGlow: "0 0 0 3px rgb(var(--ld-accent) / 0.15)",
        ldWarmGlow: "0 0 0 3px rgb(var(--ld-warm) / 0.15)"
      },
      transitionDuration: {
        DEFAULT: "200ms"
      },
      keyframes: {
        marquee: {
          "0%": { transform: "translateX(0)" },
          "100%": { transform: "translateX(-50%)" }
        },
        "btn-pulse": {
          "0%, 100%": { opacity: "1" },
          "50%": { opacity: "0.88" }
        }
      },
      animation: {
        marquee: "marquee 28s linear infinite",
        "btn-pulse": "btn-pulse 1.2s ease-in-out infinite"
      }
    }
  },
  plugins: []
};

export default config;
