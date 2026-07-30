import "server-only";

import { createAdminClient, isAdminClientConfigured } from "@/lib/supabase/admin";

/**
 * Audit logging (requirement 8).
 *
 * Writes through the service-role client into the append-only `audit_logs`
 * table created in migration 007. Clients cannot write there — a user who can
 * fabricate their own history makes the log worse than useless — so every
 * entry originates from server code that calls one of the helpers below.
 *
 * ## Three properties this module guarantees
 *
 * 1. **It never breaks the request.** Every write is best-effort and
 *    swallows its own failure. A sign-in must not fail because the audit
 *    table is unreachable; the user's ability to use the product does not
 *    depend on bookkeeping succeeding.
 * 2. **It never logs secrets.** Tokens, passwords, API keys and generated
 *    content are not accepted by these signatures at all. The metadata
 *    parameter is typed narrowly and scrubbed below, so there is no path by
 *    which a caller can casually put a credential in the log.
 * 3. **It never blocks.** Callers may fire-and-forget. `void record(...)` is
 *    the intended usage from a request handler.
 *
 * ## Privacy note
 *
 * IP address and user agent are recorded because they are what makes an abuse
 * investigation possible, and `actor_email` is captured so a trail stays
 * readable after an account is deleted. That is a deliberate retention of
 * personal data and it belongs in the privacy policy — see docs/DATABASE.md,
 * which also notes that no retention window is enforced yet.
 */

/** Mirrors the `public.audit_event` enum from migration 001. */
export type AuditEvent =
  | "login"
  | "logout"
  | "login_failed"
  | "password_reset_requested"
  | "password_reset_completed"
  | "practical_saved"
  | "practical_deleted"
  | "practical_restored"
  | "practical_favorited"
  | "practical_unfavorited"
  | "practical_opened"
  | "revision_restored"
  | "export_pdf"
  | "export_docx"
  | "role_changed"
  | "subscription_created"
  | "subscription_updated"
  | "subscription_canceled";

/**
 * Values safe to place in the metadata blob. Deliberately excludes objects
 * and arrays: nesting is how a whole request body — and with it a token or a
 * user's generated content — ends up in a log by accident.
 */
export type AuditMetadata = Record<string, string | number | boolean | null>;

export type AuditContext = {
  userId?: string | null;
  actorEmail?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  targetId?: string | null;
  metadata?: AuditMetadata;
};

/**
 * Keys that must never reach the log, matched case-insensitively as
 * substrings. A defence against a future caller passing something like
 * `{ access_token: ... }` without thinking — cheap to run, and the failure it
 * prevents is writing a live credential into a table that is by design
 * impossible to edit afterwards.
 */
const FORBIDDEN_KEY_PATTERN =
  /(token|password|secret|api[_-]?key|authorization|cookie|credential|session)/i;

/** Keeps a single value from bloating the row; the column is capped at 8 KB. */
const MAX_VALUE_LENGTH = 500;

function scrubMetadata(metadata: AuditMetadata | undefined): AuditMetadata {
  if (!metadata) return {};

  const safe: AuditMetadata = {};
  for (const [key, value] of Object.entries(metadata)) {
    if (FORBIDDEN_KEY_PATTERN.test(key)) {
      // Recorded as redacted rather than dropped, so a review can see that
      // something was filtered instead of wondering what was omitted.
      safe[key] = "[redacted]";
      continue;
    }
    safe[key] = typeof value === "string" ? value.slice(0, MAX_VALUE_LENGTH) : value;
  }
  return safe;
}

/**
 * Normalises an IP for the `inet` column.
 *
 * Postgres rejects a malformed value, which would abort the insert — and
 * `getClientIp()` in lib/api-security.ts can return a synthetic `fp:<hash>`
 * fingerprint when no IP headers are present at all. Anything that is not
 * plausibly an address becomes null rather than failing the write.
 */
function normalizeIp(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.startsWith("fp:")) return null;
  // Coarse shape check — Postgres does the authoritative parse.
  const looksLikeIp = /^[0-9a-fA-F:.]+$/.test(trimmed);
  return looksLikeIp ? trimmed : null;
}

/**
 * Writes one audit entry. Resolves to true on success, false otherwise —
 * callers are free to ignore the result, and normally should.
 */
export async function recordAuditEvent(
  event: AuditEvent,
  context: AuditContext = {}
): Promise<boolean> {
  if (!isAdminClientConfigured()) return false;

  try {
    const admin = createAdminClient();

    const { error } = await admin.rpc("record_audit_event", {
      p_event: event,
      p_user_id: context.userId ?? null,
      p_actor_email: context.actorEmail ?? null,
      p_ip_address: normalizeIp(context.ipAddress),
      p_user_agent: context.userAgent?.slice(0, MAX_VALUE_LENGTH) ?? null,
      p_target_id: context.targetId ?? null,
      p_metadata: scrubMetadata(context.metadata)
    });

    if (error) {
      // Logged, not thrown. The most likely cause during rollout is that
      // migration 007 has not been applied yet.
      console.error(`[LabDraft Audit] Failed to record ${event}: ${error.message}`);
      return false;
    }
    return true;
  } catch (err) {
    console.error(`[LabDraft Audit] Failed to record ${event}:`, err);
    return false;
  }
}

/**
 * Fire-and-forget wrapper.
 *
 * Use this from request handlers. It makes the "do not await bookkeeping"
 * intent explicit at the call site and guarantees no rejection escapes into
 * the request — an unhandled rejection in a serverless runtime can take down
 * the whole invocation, which would turn a logging failure into an outage.
 */
export function recordAuditEventAsync(event: AuditEvent, context: AuditContext = {}): void {
  void recordAuditEvent(event, context).catch(() => {
    /* already logged inside recordAuditEvent */
  });
}

/**
 * Extracts the request-derived half of an audit context.
 *
 * Kept here so every call site records the same fields in the same shape,
 * rather than each one deciding independently which headers are worth
 * capturing.
 */
export function auditContextFromRequest(req: Request): Pick<AuditContext, "ipAddress" | "userAgent"> {
  return {
    // x-real-ip is set by the platform on Vercel and cannot be spoofed by the
    // client, unlike x-forwarded-for entries appended by intermediaries —
    // same precedence lib/api-security.ts already uses.
    ipAddress: req.headers.get("x-real-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0] ?? null,
    userAgent: req.headers.get("user-agent")
  };
}
