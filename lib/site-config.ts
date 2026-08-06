export const SITE_NAME = "LabDraft";
export const SITE_DESCRIPTION =
  "Generate complete lab manuals, practical write-ups, and code studio output instantly with AI.";
/** Apex is canonical — www.labdraft.in 307-redirects here, so sitemap/robots/
 *  og:url must point at the apex or every URL we publish is a redirect hop.
 *  NOTE: a NEXT_PUBLIC_SITE_URL env var overrides this — make sure it isn't
 *  still set to the old labdraft.app domain in the deployment. */
export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://labdraft.in";

export const SITE_KEYWORDS = [
  "lab manual generator",
  "practical generator",
  "AI lab manual",
  "code studio",
  "programming practicals",
  "PDF lab manual",
  "bulk practical generation"
];

export const SITE_THEME_COLOR = "#f7f7f5";
export const SITE_BACKGROUND_COLOR = "#f7f7f5";

export const SITEMAP_ROUTES = [
  { path: "", changeFrequency: "weekly" as const, priority: 1 },
  { path: "/practical", changeFrequency: "weekly" as const, priority: 0.9 },
  { path: "/code-studio", changeFrequency: "weekly" as const, priority: 0.9 },
  { path: "/about", changeFrequency: "monthly" as const, priority: 0.7 },
  { path: "/changelog", changeFrequency: "weekly" as const, priority: 0.5 },
  { path: "/privacy", changeFrequency: "yearly" as const, priority: 0.3 },
  { path: "/terms", changeFrequency: "yearly" as const, priority: 0.3 }
];
