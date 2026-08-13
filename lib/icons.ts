/**
 * The icon registry — exactly ONE icon per app concept.
 *
 * Before this file, icons were hand-rolled inline SVG in 21 files, and several
 * concepts had drifted into multiple representations: search existed twice at
 * two sizes, the success disc three times, the disclosure chevron three times
 * with three different viewBoxes. Sizes and stroke widths were set per call
 * site, so nothing lined up.
 *
 * Rules:
 *   1. Import icons from here, never from "lucide-react" directly. That is
 *      what keeps one concept mapped to one glyph — a direct import is how
 *      the duplicates crept in last time.
 *   2. To add a concept, add a line here. Do not alias an existing concept to
 *      a second glyph.
 *   3. Named by CONCEPT (what it means in LabDraft), not by picture (what it
 *      looks like). `ProgrammingLab` rather than `Code2`, so re-skinning is a
 *      one-line change here instead of a find-and-replace across the app.
 *
 * NOT in this registry, deliberately:
 *   - Brand marks: LabDraftLogo, WordmarkBlueprint, BrandingButton. Brand, not
 *     iconography.
 *   - Third-party marks: the Google and GitHub glyphs in components/auth/
 *     AuthForm.tsx. Provider logos have fixed official artwork and are not in
 *     lucide.
 *   - ThemeToggle's sun/moon. Those are two states of one animated control
 *     with a keyframed morph in globals.css, not a static icon.
 *   - Decorative/illustrative SVG: PageBackground, HeroCardIllustrations,
 *     EngineeringDecoration, LabDecoration, CustomCursor.
 */

export {
  // ── Navigation destinations ──────────────────────────────────────
  House as Home,
  LayoutDashboard as Dashboard,
  Terminal as CodeStudio,
  Code as ProgrammingLab,
  FlaskConical as GeneralLab,
  Library,
  Star as Favourites,
  Settings,
  MessageSquare as Feedback,
  ScrollText as Changelog,
  Info as About,

  // ── Session ──────────────────────────────────────────────────────
  LogIn as SignIn,
  LogOut as SignOut,

  // ── Actions & affordances ────────────────────────────────────────
  Search,
  PanelLeftClose as Collapse,
  PanelLeftOpen as Expand,
  Download as Export,
  Upload,
  Sparkles as Generate,
  Layers as BulkMode,
  FileText as SinglePractical,
  ChevronDown
} from "lucide-react";

/** Props every registry icon accepts (lucide's own contract). */
export type { LucideIcon, LucideProps } from "lucide-react";

/**
 * Default geometry for icons rendered in the app shell.
 *
 * Collected here because the audit found icons at 14/15/16/17/18/20/26px with
 * stroke widths from 1 to 1.6 — the inconsistency was as visible as the
 * duplicate glyphs. Spread these onto a registry icon rather than restating
 * size per call site.
 */
export const ICON_SIZE = 17;
export const ICON_STROKE = 1.6;

export const iconDefaults = {
  size: ICON_SIZE,
  strokeWidth: ICON_STROKE,
  "aria-hidden": true
} as const;
