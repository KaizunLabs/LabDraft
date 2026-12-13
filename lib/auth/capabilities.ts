/**
 * Centralised capability system — the single source of truth for what each
 * tier may do.
 *
 * Requirement 5 is explicit: permission checks must not be scattered across
 * components. The failure mode that rule prevents is real and common — a
 * `user.role === "premium"` check copied into eight components, then one of
 * them is updated when a tier changes and the other seven silently drift.
 * Worse, a check written in a *component* is not a security control at all,
 * because the component runs on the user's machine.
 *
 * So this module holds the whole policy as data, and everything else asks it
 * a question. Two rules follow:
 *
 *   1. **Never branch on `role` outside this file.** If a call site needs to
 *      know something new, add a capability here rather than reading the
 *      role there.
 *   2. **A capability answer is advisory in the browser and authoritative
 *      only on the server.** Components use it to decide what to *show*.
 *      Routes use it to decide what to *allow*. The same function serves
 *      both, which is what keeps the two from disagreeing — but only the
 *      server-side call is a control.
 *
 * This module is deliberately pure, with no I/O or framework. It is
 * cheap to include in a client bundle (requirement 9) and trivially testable
 * across all four roles (requirement 10).
 */

import { PRACTICAL_GENERATIONS_PER_MONTH, type AccountPlan } from "@/lib/pdf-plans";

export type Tier = "guest" | "student" | "premium" | "admin";

export const TIERS: readonly Tier[] = ["guest", "student", "premium", "admin"];

/**
 * Everything the application can ask permission for. Adding a gated feature
 * means adding a member here and a line in CAPABILITY_MATRIX — the compiler
 * then finds every place that must be updated.
 */
export type Capability =
  | "generate"
  | "code_studio"
  | "export_pdf"
  | "export_docx"
  | "save_practical"
  | "view_history"
  | "use_favorites"
  | "pdf_library"
  | "premium_templates"
  | "priority_ai"
  | "advanced_formatting"
  | "admin_dashboard";

/**
 * Who is asking. Built server-side from a verified session (see
 * lib/auth/viewer.ts) — never from anything the client sent.
 */
export type Viewer = {
  tier: Tier;
  userId: string | null;
  /** OAuth and magic-link accounts arrive already verified. */
  emailVerified: boolean;
};

export const GUEST: Viewer = { tier: "guest", userId: null, emailVerified: false };

// ─────────────────────────────────────────────────────────────────────────
// Policy
// ─────────────────────────────────────────────────────────────────────────

/**
 * Monthly practical and daily Code Studio quotas. `null` means unlimited.
 *
 * Paid practical generation limits are resolved from the account's plan.
 */
export type TierQuota = {
  generationsPerMonth: number | null;
  codeStudioRunsPerDay: number | null;
};

export const TIER_QUOTAS: Record<Tier, TierQuota> = {
  guest: { generationsPerMonth: PRACTICAL_GENERATIONS_PER_MONTH.guest, codeStudioRunsPerDay: 10 },
  student: { generationsPerMonth: PRACTICAL_GENERATIONS_PER_MONTH.free, codeStudioRunsPerDay: 100 },
  premium: { generationsPerMonth: null, codeStudioRunsPerDay: null },
  // Admins are staff, not a paid tier. Unlimited so support work is never
  // blocked by a quota.
  admin: { generationsPerMonth: null, codeStudioRunsPerDay: null }
};

/**
 * Which capabilities each tier holds.
 *
 * Note what guests keep: generation, Code Studio and both export formats.
 * That is the decision from Phase 3 — those features shipped before accounts
 * existed and taking them away would be a regression for existing users.
 * Signing in adds persistence (saving, history, favorites), it does not
 * unlock what already worked.
 */
const CAPABILITY_MATRIX: Record<Tier, readonly Capability[]> = {
  guest: ["generate", "code_studio", "export_pdf", "export_docx"],

  student: [
    "generate",
    "code_studio",
    "export_pdf",
    "export_docx",
    "save_practical",
    "view_history",
    "use_favorites",
    "pdf_library"
  ],

  premium: [
    "generate",
    "code_studio",
    "export_pdf",
    "export_docx",
    "save_practical",
    "view_history",
    "use_favorites",
    "pdf_library",
    "premium_templates",
    "priority_ai",
    "advanced_formatting"
  ],

  admin: [
    "generate",
    "code_studio",
    "export_pdf",
    "export_docx",
    "save_practical",
    "view_history",
    "use_favorites",
    "pdf_library",
    "premium_templates",
    "priority_ai",
    "advanced_formatting",
    "admin_dashboard"
  ]
};

/**
 * Capabilities that additionally require a confirmed email address.
 *
 * Scoped to things that persist data or spend real resources. Generation and
 * export are absent on purpose: they already work for guests, so demanding
 * verification for them would make signing up strictly worse than staying
 * anonymous — which is exactly the trap that makes people abandon signup.
 */
const REQUIRES_VERIFIED_EMAIL: ReadonlySet<Capability> = new Set<Capability>([
  "save_practical",
  "pdf_library"
]);

// ─────────────────────────────────────────────────────────────────────────
// Results
// ─────────────────────────────────────────────────────────────────────────

/**
 * Mirrors the `{ ok } | { ok, status, error }` shape used by
 * lib/api-security.ts and lib/supabase/session.ts, so a capability check
 * drops into the existing route preflight chain as one more step.
 *
 * `reason` is a stable machine-readable code so the UI can pick its own
 * wording (an upgrade prompt reads differently from a quota message) without
 * string-matching `message`.
 */
export type DenialReason =
  | "requires_account"
  | "requires_premium"
  | "requires_verified_email"
  | "quota_exceeded";

export type CapabilityDenied = {
  allowed: false;
  reason: DenialReason;
  message: string;
  status: number;
};

export type CapabilityResult = { allowed: true } | CapabilityDenied;

const ALLOWED: CapabilityResult = { allowed: true };

// ─────────────────────────────────────────────────────────────────────────
// Core query
// ─────────────────────────────────────────────────────────────────────────

/** Raw matrix lookup. Ignores quota and email verification. */
export function hasCapability(viewer: Viewer, capability: Capability): boolean {
  return CAPABILITY_MATRIX[viewer.tier].includes(capability);
}

/**
 * Full check: matrix membership, then email verification.
 *
 * Quota is deliberately NOT considered here — it needs today's usage, which
 * this pure module has no way to obtain. Quota-bearing capabilities have
 * their own function below that takes usage as an argument.
 */
export function can(viewer: Viewer, capability: Capability): CapabilityResult {
  if (!hasCapability(viewer, capability)) {
    // Distinguish "sign in to get this" from "upgrade to get this" — the two
    // need completely different prompts, and conflating them is how a user
    // ends up being told to upgrade when they simply are not logged in.
    if (viewer.tier === "guest") {
      return {
        allowed: false,
        reason: "requires_account",
        message: "Sign in to use this feature.",
        status: 401
      };
    }
    return {
      allowed: false,
      reason: "requires_premium",
      message: "This feature is available on LabDraft Premium.",
      status: 403
    };
  }

  if (REQUIRES_VERIFIED_EMAIL.has(capability) && !viewer.emailVerified) {
    return {
      allowed: false,
      reason: "requires_verified_email",
      message: "Please verify your email address to use this feature.",
      status: 403
    };
  }

  return ALLOWED;
}

// ─────────────────────────────────────────────────────────────────────────
// Quota
// ─────────────────────────────────────────────────────────────────────────

export type UsageToday = {
  generations: number;
  codeStudioRuns: number;
};

export const EMPTY_USAGE: UsageToday = { generations: 0, codeStudioRuns: 0 };

/** Remaining allowance, or null when the tier is unlimited. */
export function generationLimit(viewer: Viewer, plan: AccountPlan = "free"): number | null {
  return viewer.tier === "student"
    ? PRACTICAL_GENERATIONS_PER_MONTH[plan]
    : TIER_QUOTAS[viewer.tier].generationsPerMonth;
}

export function remainingGenerations(viewer: Viewer, generationsThisMonth: number, plan?: AccountPlan): number | null {
  const limit = generationLimit(viewer, plan);
  if (limit === null) return null;
  return Math.max(0, limit - generationsThisMonth);
}

export function remainingCodeStudioRuns(viewer: Viewer, usage: UsageToday): number | null {
  const limit = TIER_QUOTAS[viewer.tier].codeStudioRunsPerDay;
  if (limit === null) return null;
  return Math.max(0, limit - usage.codeStudioRuns);
}

/**
 * The named helpers requirement 5 asks for. Each returns a full result rather
 * than a boolean so the caller gets the status code and the user-facing
 * message without re-deriving them.
 */
export function canGenerate(viewer: Viewer, generationsThisMonth = 0, plan?: AccountPlan): CapabilityResult {
  const base = can(viewer, "generate");
  if (!base.allowed) return base;

  const remaining = remainingGenerations(viewer, generationsThisMonth, plan);
  if (remaining !== null && remaining <= 0) {
    return {
      allowed: false,
      reason: "quota_exceeded",
      message:
        viewer.tier === "guest"
          ? "You've used this month's guest generations. Sign in for a higher monthly limit."
          : "You've reached this month's generation limit. It resets on the first of the month at 00:00 UTC.",
      status: 429
    };
  }
  return ALLOWED;
}

export function canUseCodeStudio(viewer: Viewer, usage: UsageToday = EMPTY_USAGE): CapabilityResult {
  const base = can(viewer, "code_studio");
  if (!base.allowed) return base;

  const remaining = remainingCodeStudioRuns(viewer, usage);
  if (remaining !== null && remaining <= 0) {
    return {
      allowed: false,
      reason: "quota_exceeded",
      message:
        viewer.tier === "guest"
          ? "You've used today's free Code Studio runs. Sign in for a higher daily limit."
          : "You've reached today's Code Studio limit. It resets at midnight UTC.",
      status: 429
    };
  }
  return ALLOWED;
}

export function canSave(viewer: Viewer): CapabilityResult {
  return can(viewer, "save_practical");
}

export function canExport(viewer: Viewer, format: "pdf" | "docx" = "pdf"): CapabilityResult {
  return can(viewer, format === "pdf" ? "export_pdf" : "export_docx");
}

export function canUsePremium(viewer: Viewer): CapabilityResult {
  return can(viewer, "premium_templates");
}

export function canViewHistory(viewer: Viewer): CapabilityResult {
  return can(viewer, "view_history");
}

export function canUseFavorites(viewer: Viewer): CapabilityResult {
  return can(viewer, "use_favorites");
}

export function canAccessAdminDashboard(viewer: Viewer): CapabilityResult {
  return can(viewer, "admin_dashboard");
}

// ─────────────────────────────────────────────────────────────────────────
// Branding
// ─────────────────────────────────────────────────────────────────────────

/**
 * Whether an export carries the guest watermark.
 *
 * Separate from the export capability because every tier may export — the
 * difference is what the document looks like, not whether it is produced.
 *
 * Note this governs the *guest* watermark only. Mandatory LabDraft
 * attribution (logo, "Generated by LabDraft" footer, PDF metadata) applies to
 * every document at every tier and is not a capability, because nothing can
 * turn it off.
 */
export function exportsAreWatermarked(viewer: Viewer): boolean {
  return viewer.tier === "guest";
}

/** Convenience predicate for UI that only needs "is this a paid account". */
export function isPremium(viewer: Viewer): boolean {
  return viewer.tier === "premium" || viewer.tier === "admin";
}

export function isSignedIn(viewer: Viewer): boolean {
  return viewer.userId !== null && viewer.tier !== "guest";
}
