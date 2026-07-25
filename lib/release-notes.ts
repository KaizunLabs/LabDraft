/**
 * The single structured source for the public /changelog page — both the
 * release timeline and the roadmap render entirely from the arrays below.
 *
 * Adding a release or moving a roadmap item is an edit HERE and nowhere else:
 * the page maps over `RELEASES` and `ROADMAP` and never hardcodes an entry.
 * Keep `RELEASES` newest-first; the current shipping version is marked by
 * matching `APP_VERSION`, not by a hand-set flag, so it can never drift.
 */
import { APP_VERSION } from "@/lib/app-version";

export type Release = {
  /** Bare semver, e.g. "1.0.6" — the "v" prefix is added at render time. */
  version: string;
  /** Editorial title for the release, e.g. "Product Experience Update". */
  title: string;
  /** ISO date (YYYY-MM-DD) or null for releases whose exact date predates
   *  structured tracking. */
  date: string | null;
  /** Short, scannable highlights — one line each, no trailing punctuation. */
  highlights: readonly string[];
};

export type RoadmapStatus = "completed" | "in-progress" | "planned";

export type RoadmapItem = {
  title: string;
  status: RoadmapStatus;
  /** One-line description; optional so the list can stay terse. */
  description?: string;
};

export const ROADMAP_STATUS_LABEL: Record<RoadmapStatus, string> = {
  completed: "Completed",
  "in-progress": "In Progress",
  planned: "Planned"
};

/** Display order for the three roadmap columns/groups. */
export const ROADMAP_STATUS_ORDER: readonly RoadmapStatus[] = ["completed", "in-progress", "planned"];

export const RELEASES: readonly Release[] = [
  {
    version: "1.0.6",
    title: "Product Experience Update",
    date: "2026-07-24",
    highlights: [
      "Universal search with a Ctrl/Cmd+K command palette",
      "Results pre-select the whole form — nothing to re-pick",
      "Developer dashboard: provider health, metrics, live requests",
      "One reusable Generation Progress component across every generator",
      "35 new General Practical subjects across three new categories",
      "Rebalanced hero so all product cards clear the fold",
      "Brand polish — deeper burnished-copper accent"
    ]
  },
  {
    version: "1.0.5",
    title: "Premium Design System",
    date: "2026-07-23",
    highlights: [
      "Unified drafting-sheet surfaces across all three generators",
      "Interactive illustrated hero with per-card parallax",
      "Trust marquee and blueprint wordmark on the homepage",
      "Comment-free generated code, enforced end to end"
    ]
  },
  {
    version: "1.0.4",
    title: "Quality & Resilience",
    date: "2026-07-22",
    highlights: [
      "Per-provider attempt timeouts so one slow backend can't stall a request",
      "Daily-quota vs burst rate limits handled differently",
      "Malformed output cools the offending provider instead of retrying it",
      "Environment-aware terminal output and auto-generated tool-skin screenshots"
    ]
  },
  {
    version: "1.0.3",
    title: "AI Gateway",
    date: "2026-07-18",
    highlights: [
      "Multi-provider support: Groq, Gemini, OpenRouter, NVIDIA",
      "Automatic failover with per-provider health cooldowns",
      "Structured per-attempt logging that never records prompts",
      "General Practical Lab — first release"
    ]
  },
  {
    version: "1.0.2",
    title: "UI Polish",
    date: "2026-07-16",
    highlights: [
      "Certificate and index front matter for exports",
      "Premium circular-reveal theme transition",
      "Distributed rate limits, spend guard and CSP hardening",
      "Redesigned PDF borders and multi-column index"
    ]
  },
  {
    version: "1.0.1",
    title: "Generation Improvements",
    date: "2026-07-14",
    highlights: [
      "Syllabus file upload and DOCX export",
      "Bulk generation with combined-manual output",
      "Engineering-paper design system and theming",
      "Section-selection checkboxes with a dynamic prompt schema"
    ]
  },
  {
    version: "1.0.0",
    title: "Initial Release",
    date: "2026-07-06",
    highlights: [
      "AI-generated programming practical write-ups",
      "Aim to theory, algorithm, code and output",
      "Client-side PDF generation"
    ]
  }
];

export const ROADMAP: readonly RoadmapItem[] = [
  { title: "AI Gateway", status: "completed", description: "Multi-provider failover" },
  { title: "Premium Design System", status: "completed", description: "Unified across generators" },
  { title: "Universal Search", status: "completed", description: "Command palette + deep links" },
  { title: "Developer Dashboard", status: "completed", description: "Provider health & metrics" },
  { title: "Generation Progress", status: "completed", description: "Reusable staged progress" },
  { title: "PDF Generation 2.0", status: "in-progress", description: "Richer layouts & typography" },
  { title: "AI Reviewer 2.0", status: "in-progress", description: "Self-checking generated output" },
  { title: "Authentication", status: "planned", description: "Optional accounts" },
  { title: "User Dashboard", status: "planned", description: "Saved practicals & history" },
  { title: "Cloud Sync", status: "planned", description: "Across devices" },
  { title: "Team Workspaces", status: "planned", description: "Shared branding & manuals" },
  { title: "Premium Plans", status: "planned", description: "Higher limits" },
  { title: "Public API", status: "planned", description: "Programmatic generation" }
];

/** The version currently deployed, so the timeline can badge exactly one
 *  release "Current" without a hand-maintained flag. */
export const CURRENT_VERSION = APP_VERSION;

export function roadmapByStatus(status: RoadmapStatus): RoadmapItem[] {
  return ROADMAP.filter((item) => item.status === status);
}
