export const SITE_NAME = "LabDraft";
export const SITE_DESCRIPTION =
  "Generate complete lab manuals, practical write-ups, and code studio output instantly with AI.";
export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.labdraft.in";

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
  { path: "/privacy", changeFrequency: "yearly" as const, priority: 0.3 },
  { path: "/terms", changeFrequency: "yearly" as const, priority: 0.3 }
];
