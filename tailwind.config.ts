import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./pages/**/*.{js,ts,jsx,tsx,mdx}"
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-inter)", "system-ui", "sans-serif"]
      },
      colors: {
        ld: {
          bg: "#0f1013",
          surface: "#16191f",
          elevated: "#1e2128",
          border: "#2a2f3a",
          borderFocus: "#3d4452",
          text: "#e8eaed",
          text2: "#8b9099",
          muted: "#4a4f5a",
          accent: "#c5c9d0",
          warm: "#de8c7b"
        }
      },
      boxShadow: {
        ldSoft: "0 8px 32px rgba(0, 0, 0, 0.4), inset 0 1px 0 rgba(255, 255, 255, 0.05)",
        ldGlow: "0 0 0 1px rgba(197, 201, 208, 0.1), 0 0 36px rgba(197, 201, 208, 0.08)",
        ldWarmGlow: "0 0 0 1px rgba(222, 140, 123, 0.12), 0 0 32px rgba(222, 140, 123, 0.08)"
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
