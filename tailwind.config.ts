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
        display: ["var(--font-display)", "var(--font-inter)", "system-ui", "sans-serif"]
      },
      colors: {
        ld: {
          /* "Engineering paper" theme — RGB triplets defined in globals.css
             for :root (light) and [data-theme="dark"] */
          bg: "rgb(var(--ld-bg) / <alpha-value>)",
          surface: "rgb(var(--ld-surface) / <alpha-value>)",
          elevated: "rgb(var(--ld-elevated) / <alpha-value>)",
          border: "rgb(var(--ld-border) / <alpha-value>)",
          borderFocus: "rgb(var(--ld-border-focus) / <alpha-value>)",
          text: "rgb(var(--ld-text) / <alpha-value>)",
          text2: "rgb(var(--ld-text2) / <alpha-value>)",
          muted: "rgb(var(--ld-muted) / <alpha-value>)",
          accent: "rgb(var(--ld-accent) / <alpha-value>)",
          secondary: "rgb(var(--ld-secondary) / <alpha-value>)",
          warm: "rgb(var(--ld-warm) / <alpha-value>)"
        }
      },
      boxShadow: {
        ldSoft: "0 1px 2px rgba(30, 36, 41, 0.05), 0 4px 16px rgba(30, 36, 41, 0.06)",
        ldGlow: "0 0 0 3px rgba(179, 77, 52, 0.15)",
        ldWarmGlow: "0 0 0 3px rgba(194, 94, 66, 0.15)"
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
