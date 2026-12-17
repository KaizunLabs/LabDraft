import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import type { ReactNode } from "react";
import { Analytics } from "@vercel/analytics/react";
import AppShell from "@/components/shell/AppShell";
import CustomCursor from "@/components/CustomCursor";
import FeedbackButton from "@/components/FeedbackButton";
import SessionTracker from "@/components/SessionTracker";
import SiteFooter from "@/components/SiteFooter";
import {
  SITE_DESCRIPTION,
  SITE_KEYWORDS,
  SITE_NAME,
  SITE_THEME_COLOR,
  SITE_URL
} from "@/lib/site-config";
import "./globals.css";

const inter = localFont({
  src: "../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2",
  variable: "--font-inter",
  display: "swap",
  weight: "100 900"
});

const display = localFont({
  src: "../node_modules/@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-wght-normal.woff2",
  variable: "--font-display",
  display: "swap",
  weight: "200 800"
});

/**
 * The redesign leans on a mono face for every eyebrow, field label, figure
 * caption and timestamp — it carries as much of the look as the display face
 * does, so it is a brand font here rather than a code-only fallback.
 *
 * globals.css already referenced `var(--font-mono, ui-monospace, ...)` before
 * this variable existed, so that rule was silently taking the fallback; it now
 * resolves.
 */
const mono = localFont({
  src: [
    { path: "../node_modules/@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff2", weight: "400" },
    { path: "../node_modules/@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2", weight: "500" },
    { path: "../node_modules/@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-600-normal.woff2", weight: "600" }
  ],
  variable: "--font-mono",
  display: "swap"
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: SITE_THEME_COLOR
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: `${SITE_NAME} — AI Lab Manual Generator`,
    template: `%s | ${SITE_NAME}`
  },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  keywords: SITE_KEYWORDS,
  authors: [{ name: SITE_NAME, url: SITE_URL }],
  creator: SITE_NAME,
  publisher: SITE_NAME,
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true
    }
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    url: SITE_URL,
    siteName: SITE_NAME,
    title: `${SITE_NAME} — AI Lab Manual Generator`,
    description: SITE_DESCRIPTION,
    images: [
      {
        url: "/3D_logo.png",
        width: 800,
        height: 800,
        alt: "LabDraft Logo"
      }
    ]
  },
  twitter: {
    card: "summary_large_image",
    title: `${SITE_NAME} — AI Lab Manual Generator`,
    description: SITE_DESCRIPTION,
    images: ["/3D_logo.png"]
  },
  appleWebApp: {
    capable: true,
    title: SITE_NAME,
    statusBarStyle: "default"
  },
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/favicon.ico" },
      { url: "/favicon-16x16.png", sizes: "16x16", type: "image/png" },
      { url: "/favicon-32x32.png", sizes: "32x32", type: "image/png" },
      { url: "/logo_transparent.png", type: "image/png" }
    ],
    shortcut: ["/favicon.ico", "/logo_transparent.png"],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
    other: [
      {
        rel: "icon",
        url: "/android-chrome-192x192.png",
        sizes: "192x192",
        type: "image/png"
      },
      {
        rel: "icon",
        url: "/android-chrome-512x512.png",
        sizes: "512x512",
        type: "image/png"
      }
    ]
  }
};

export default function RootLayout({
  children
}: Readonly<{
  children: ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${display.variable} ${mono.variable}`}
      suppressHydrationWarning
    >
      <head>
        {/* Apply the saved theme before first paint to avoid a flash */}
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var m=location.search.match(/[?&]theme=(dark|light|system)(?:&|$)/);var p=m&&m[1];if(p==="dark"||p==="light"){localStorage.setItem("labdraft_theme",p);}else if(p==="system"){localStorage.removeItem("labdraft_theme");}var t=localStorage.getItem("labdraft_theme");if(t!=="dark"&&t!=="light"){t=window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";}document.documentElement.dataset.theme=t;}catch(e){}})();`
          }}
        />
      </head>
      <body className="font-sans">
        <CustomCursor />
        <SessionTracker />
        {/* Every route renders inside the shell, which owns the sidebar, the
            fixed header and the background texture. SiteFooter is passed as a
            slot rather than rendered here so it sits inside the content column,
            offset by the sidebar, instead of spanning underneath it.

            Both children and footer stay server-rendered: AppShell is a client
            component, but slots passed into one are not pulled into its bundle. */}
        <AppShell footer={<SiteFooter />}>{children}</AppShell>
        <FeedbackButton />
        <Analytics />
      </body>
    </html>
  );
}
