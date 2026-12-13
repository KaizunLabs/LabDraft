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
  planned: "Future Improvements"
};

/** Display order for the three roadmap columns/groups. */
export const ROADMAP_STATUS_ORDER: readonly RoadmapStatus[] = ["completed", "in-progress", "planned"];

export const RELEASES: readonly Release[] = [
  {
    version: "2.1.0",
    title: "Faster Pages & Release Readiness",
    date: "2026-12-12",
    highlights: [
      "The shared backdrop stays still and the desktop cursor stops updating when it settles",
      "Word export, terminal image capture, and sign-in libraries load when needed",
      "Shared Redis and durable account counters support the release candidate",
      "Weekly PDF allowances track new exports while unchanged re-downloads stay free",
      "A public Plans page and signed-in billing screen make plan details and sandbox billing easier to find"
    ]
  },
  {
    version: "2.0.9",
    title: "Traffic Readiness & Interface Polish",
    date: "2026-10-17",
    highlights: [
      "Clearer privacy information explains current data handling",
      "Shared AI limit support can fail closed when a distributed store is configured, with a launch check for traffic preparation",
      "Document uploads receive a ZIP expansion check before extraction and account routes avoid unnecessary session refreshes",
      "Scrollbars follow the site theme across pages and nested controls; Code Studio's terminal appearance picker now uses the same styled, keyboard-accessible menu"
    ]
  },
  {
    version: "2.0.8",
    title: "Code Studio Terminal & Readability",
    date: "2026-10-03",
    highlights: [
      "Code Studio offers macOS, Windows Terminal, PowerShell, VS Code and Kali Linux window appearances without changing execution behavior",
      "R, Ruby, Lua and Kali Linux Commands join the Code Studio technology picker",
      "Editor and terminal contrast is clearer in both themes; output images contain only the raw result on a black canvas"
    ]
  },
  {
    version: "2.0.7",
    title: "Search, Interactive Code & Library Polish",
    date: "2026-10-01",
    highlights: [
      "Global search now indexes the complete Engineering subject catalog, including Kali Linux, image processing and account destinations, with relevant generator deep links",
      "Selecting an unambiguous programming subject can suggest its language while preserving every later manual language choice",
      "Programming generation adds Auto, User input and Fixed sample behavior; calculators and other app-like tasks must read and validate runtime input instead of hard-coding an example",
      "Generation progress now reports observable request/checking states and actual elapsed time without invented section progress or completion estimates",
      "The homepage opens the saved Library directly and rotates six subject examples from a randomized starting practical",
      "The global catalog expands to 278 subjects with image processing, Python OOP, privacy, AI security, mobile security, cloud security, IoT security and penetration-testing topics",
      "Explicit saves, structured Library views, signed-in quota checks, monthly usage summaries and terminal-environment consistency complete the account-history reliability work"
    ]
  },
  {
    version: "2.0.6",
    title: "Bulk Input & Capacity Recovery",
    date: "2026-09-28",
    highlights: [
      "Multi-paragraph Engineering aims now use a consistent 2,000-character limit across forms, batch preflight, and the generation API",
      "Bulk batches check every resolved aim before sending requests, with clear feedback for invalid items",
      "An optional Automatic recovery setting waits through short free-provider cooldowns and retries while keeping pending items out of failure recovery",
      "The bulk side queue follows the permanent parsed manifest, including pasted practicals"
    ]
  },
  {
    version: "2.0.5",
    title: "Bulk State & Free AI Failover",
    date: "2026-09-28",
    highlights: [
      "Pending bulk slots remain in the generation queue, while recovery controls appear only for failed practicals",
      "Provider-specific content refusals can fail over to another approved free provider without disabling the first provider for unrelated requests",
      "OpenRouter's fallback uses a verified zero-priced free model after the previous free model became unavailable"
    ]
  },
  {
    version: "2.0.4",
    title: "Bulk Generation Status Hotfix",
    date: "2026-09-28",
    highlights: [
      "Pending bulk practicals are no longer displayed as generation failures while their requests are still running",
      "The bulk result panel now reports active generation honestly and keeps PDF/DOCX actions disabled until the run settles",
      "Retry and manual-completion controls appear only for genuinely failed slots; permanent numbering and reserved-page recovery remain unchanged",
      "The production AI model configuration is unchanged: Groq GPT-OSS 120B remains primary with the existing free fallbacks"
    ]
  },
  {
    version: "2.0.3",
    title: "Generator & Export Correctness",
    date: "2026-09-27",
    highlights: [
      "Searchable subject, language, environment, and technology selectors now commit cleanly without reopening after focus restoration",
      "Generated results are session-only and automatically hidden when generation-defining inputs no longer match",
      "Java, shell, C, and C++ execution metadata now stays consistent across prompts, previews, terminal figures, PDF, and DOCX exports",
      "Algorithm practicals now include assumptions, complexity and edge-case counts; generated output is labelled verified only after successful sandbox execution",
      "Bulk PDF and DOCX export now preserves every requested slot: failures can be retried or completed manually and receive clearly labelled reserved pages in partial exports",
      "Supabase migration history now matches the audited 14-migration production schema, allowing Git preview reconciliation without replaying schema changes",
      "Tool-dependent terminal examples reject common evidence contradictions and remain clearly labelled as simulated or unverified until independently observed",
      "Missing or corrupt figures are omitted cleanly while PDF and DOCX text, numbering, pagination, and problem/aim structure remain coherent",
      "Engineering and General generators remain overflow-free across compact 320px phones, tablets, and desktop workstations"
    ]
  },
  {
    version: "2.0.2",
    title: "Reliability & Responsive Polish",
    date: "2026-09-21",
    highlights: [
      "Free-only AI routing now fails closed through the approved provider chain instead of silently selecting paid capacity",
      "Provider health, task-aware routing, bulk distribution, and quota handling were tightened with a sanitized manual verification command",
      "A protected daily read-only database health request keeps the free Supabase project active without fake users, sessions, or writes",
      "Homepage product cards, the feedback form, and the shared header now remain collision-free from compact 320px phones through tablet layouts",
      "Feedback categories now use stable responsive rows, accessible pressed states, and mobile-sized touch targets"
    ]
  },
  {
    version: "2.0.1",
    title: "P1 Generator Experience & Visual Polish",
    date: "2026-08-14",
    highlights: [
      "Execution Environment & Shell Picker — Polished combobox picker supporting Auto-detect, Bash / Shell, PowerShell, CMD, Terminal, Kali Linux, and IDE / Code Editor with secondary OS descriptions",
      "Terminal Style Figure Skins — Restored macOS and Windows terminal visual figure skins with smart shell-matching defaults and manual overrides across Single and Bulk flows",
      "Green Volumetric Lighting — Minimal, cinematic atmospheric green/sage ambient illumination with slow GPU-accelerated drift and complete prefers-reduced-motion support",
      "Language Picker Overhaul — Searchable language combobox with keyboard navigation and interactive technology stack chip tag editor",
      "Configuration Panel Architecture — Segmented 3-tab configuration panel (Execution & Environment, Structure, Formatting & References) with dynamic natural height expansion",
      "Full-Width Generator Workstation — Responsive full-width layout with compact subordinate badge practical number input",
      "Preserved Compatibility — 100% backward compatibility maintained across AI generation prompts, steps parsing, PDF, and DOCX export pipelines"
    ]
  },
  {
    version: "2.0.0",
    title: "User Accounts, Subject Catalog & Complete Platform Rebuild",
    date: "2026-08-08",
    highlights: [
      "Note: v2.0.0 represents the complete platform rebuild shipped continuously since v1.0.6, bringing user accounts, cloud storage, a 268-subject catalog, and parallel generation.",
      "Accounts & Cloud Library — Authentication and cloud-library infrastructure introduced in v2.0.0",
      "Accounts & Library — Personal user dashboard (/dashboard) and cloud-saved practicals library (/dashboard/practicals) with version history, revision restoration, and favourites",
      "Accounts & Library — v1 Practicals REST API with 8 endpoints for cloud practical management and secure authorization",
      "Global Subject Catalog — 268 verified global subjects across 18 engineering and natural science branches",
      "Global Subject Catalog — Typeahead subject search matching names, abbreviations (DAA, OOP, SEPM), and aliases, plus private custom subject creation",
      "Interface & Shell — Global app shell featuring a retractable overlay sidebar, three-zone header, theme controls, and background grain texture",
      "Generation Engine — Choice between sequential single-voice ('Accurate') and parallel multi-provider ('Fast') bulk generation with up to 3 concurrent runs",
      "Generation Engine — Redesigned workstation UX with deferred preview, animated form-to-preview transitions, and real-time StageBar progress",
      "Exports & Figures — Monospaced Courier-Bold code blocks across all exported PDF and Word DOCX documents",
      "Exports & Figures — Choice of macOS and Windows Terminal visual skins for command-line output figures",
      "Product Tour & Polish — Interactive 5-step tutorial page (/about) and streamlined 55% shorter homepage fold"
    ]
  },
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
  { title: "Multi-Provider AI Gateway", status: "completed", description: "Free-only routing, health checks & failover" },
  { title: "Engineering & General Generators", status: "completed", description: "Single and bulk practical workflows" },
  { title: "Engineering Bulk Modes", status: "completed", description: "Sequential Accurate and parallel Fast runs" },
  { title: "Bulk Recovery & Partial Export", status: "completed", description: "Retry, manual completion & reserved pages" },
  { title: "PDF & DOCX Export", status: "completed", description: "Browser-built manuals with code and figures" },
  { title: "Accounts & Private Library", status: "completed", description: "Save, search, favourite & restore practicals" },
  { title: "Subject Catalog & Universal Search", status: "completed", description: "278 subjects, aliases & deep links" },
  { title: "Reference PDF Guidance", status: "completed", description: "Branding, structure and visual hints" },
  { title: "Code Studio & Diagnostics", status: "completed", description: "Code workflows and provider health tools" },
  { title: "Responsive App Shell", status: "completed", description: "Sidebar, themes and mobile navigation" },
  { title: "Generation Reliability", status: "in-progress", description: "Provider recovery, timeouts and clearer errors" },
  { title: "Output Quality Checks", status: "in-progress", description: "Structure, code and evidence validation" },
  { title: "Export Consistency", status: "in-progress", description: "PDF/DOCX parity, pagination and typography" },
  { title: "Account Usage Accuracy", status: "in-progress", description: "Durable daily and monthly signed-in counters" },
  { title: "Editable Saved Practicals", status: "planned", description: "Revise sections without regenerating everything" },
  { title: "Bulk Session Recovery", status: "planned", description: "Resume interrupted work after a refresh" },
  { title: "Reference-Guided Layouts", status: "planned", description: "Closer bounded matching from uploaded samples" },
  { title: "Per-Figure Controls", status: "planned", description: "Regenerate or replace one figure independently" },
  { title: "Mobile Workstation Polish", status: "planned", description: "Improve dense bulk and preview controls" },
  { title: "Broader Verified Execution", status: "planned", description: "Verify more languages with real runtimes" }
];

/** The version currently deployed, so the timeline can badge exactly one
 *  release "Current" without a hand-maintained flag. */
export const CURRENT_VERSION = APP_VERSION;

export function roadmapByStatus(status: RoadmapStatus): RoadmapItem[] {
  return ROADMAP.filter((item) => item.status === status);
}
