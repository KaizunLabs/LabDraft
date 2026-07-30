/**
 * Startup validation for Supabase environment configuration.
 *
 * Follows the same design rule as lib/ai/env.ts: a missing key disables one
 * capability, it never stops the process. Auth being unconfigured must not
 * take down practical generation, Code Studio, exports or the static pages —
 * all of which work without an account and must keep working (see the
 * guest tier in docs/ARCHITECTURE.md).
 *
 * There is exactly one exception, below: a *secret* key found in a
 * NEXT_PUBLIC_ variable is reported as CRITICAL, because that value is
 * inlined into the client bundle and handed to every visitor. A
 * service-role key bypasses Row Level Security entirely, so publishing one
 * is a full database compromise — read, write and delete on every user's
 * rows. That is worth shouting about on every boot.
 *
 * Never logs a key value — only variable names, presence, and the key's
 * *kind* (which is derived from the token's own public claims, not secret).
 */

export const SUPABASE_URL_VAR = "NEXT_PUBLIC_SUPABASE_URL";
export const SUPABASE_ANON_KEY_VAR = "NEXT_PUBLIC_SUPABASE_ANON_KEY";
export const SUPABASE_SERVICE_ROLE_KEY_VAR = "SUPABASE_SERVICE_ROLE_KEY";

/**
 * Supabase issues two generations of keys. Both are recognised so this check
 * keeps working after a project migrates:
 *   - legacy JWTs, whose payload carries a `role` claim (`anon` /
 *     `service_role`)
 *   - the newer opaque keys, distinguished by prefix (`sb_publishable_` /
 *     `sb_secret_`)
 */
export type SupabaseKeyKind = "anon" | "service_role" | "publishable" | "secret" | "unknown";

/** True for the two kinds that must never reach a browser. */
export function isSecretKeyKind(kind: SupabaseKeyKind): boolean {
  return kind === "service_role" || kind === "secret";
}

function base64UrlDecode(segment: string): string | null {
  const base64 = segment.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "=");
  try {
    // `atob` exists in Node 18+ and in the Edge runtime; Buffer does not exist
    // in Edge. Prefer atob and fall back so this module stays usable from
    // middleware later (Phase 2) as well as from Node route handlers.
    if (typeof atob === "function") return atob(padded);
    if (typeof Buffer !== "undefined") return Buffer.from(padded, "base64").toString("utf8");
    return null;
  } catch {
    return null;
  }
}

/**
 * Classifies a key WITHOUT verifying its signature. That is deliberate and
 * safe: the only decision made from the result is "is this the wrong kind of
 * key for the variable it is sitting in", which is a configuration question,
 * never an authorisation one. No trust is placed in the claim.
 */
export function classifySupabaseKey(rawKey: string | undefined): SupabaseKeyKind {
  const key = rawKey?.trim();
  if (!key) return "unknown";

  if (key.startsWith("sb_secret_")) return "secret";
  if (key.startsWith("sb_publishable_")) return "publishable";

  const parts = key.split(".");
  if (parts.length !== 3) return "unknown";

  const payloadJson = base64UrlDecode(parts[1] ?? "");
  if (!payloadJson) return "unknown";

  try {
    const payload = JSON.parse(payloadJson) as { role?: unknown };
    if (payload.role === "service_role") return "service_role";
    if (payload.role === "anon") return "anon";
    return "unknown";
  } catch {
    return "unknown";
  }
}

export type SupabaseEnvReport = {
  /** Project URL, or null when unset/malformed. */
  url: string | null;
  urlConfigured: boolean;
  anonConfigured: boolean;
  /** Server-only. Absent is normal until the admin paths land. */
  serviceRoleConfigured: boolean;
  /** True when the browser + server clients can be constructed. */
  usable: boolean;
  /** Variable names that are absent, for the warning line. */
  missing: string[];
  /**
   * Misconfigurations that are dangerous rather than merely incomplete.
   * Non-empty means "fix before deploying", not "feature unavailable".
   */
  critical: string[];
};

/**
 * Reads the two public values.
 *
 * These MUST be written as static `process.env.NEXT_PUBLIC_*` expressions,
 * never as `process.env[SOME_CONSTANT]`. Next.js inlines NEXT_PUBLIC_ values
 * into the client bundle by textually substituting the static form at build
 * time; a computed key is invisible to that substitution, so in the browser
 * it evaluates to `undefined` and every client-side Supabase call silently
 * fails as "not configured". The named constants above are kept for error
 * messages only — do not use them to read.
 */
function readPublicEnv(): { url: string | undefined; anonKey: string | undefined } {
  return {
    url: process.env.NEXT_PUBLIC_SUPABASE_URL?.trim(),
    anonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim()
  };
}

function readUrl(): { url: string | null; error: string | null } {
  const raw = readPublicEnv().url;
  if (!raw) return { url: null, error: null };

  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return { url: null, error: `${SUPABASE_URL_VAR} is not a valid URL.` };
  }

  // http would send the session cookie and every query in cleartext. Allow it
  // only for a local Supabase stack, which is the one legitimate case.
  const isLocal = parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
  if (parsed.protocol !== "https:" && !isLocal) {
    return { url: null, error: `${SUPABASE_URL_VAR} must use https (got ${parsed.protocol}//).` };
  }

  return { url: parsed.origin, error: null };
}

export function inspectSupabaseEnvironment(): SupabaseEnvReport {
  const critical: string[] = [];
  const missing: string[] = [];

  const { url, error: urlError } = readUrl();
  if (urlError) critical.push(urlError);
  if (!url) missing.push(SUPABASE_URL_VAR);

  const anonRaw = readPublicEnv().anonKey;
  const anonKind = classifySupabaseKey(anonRaw);
  if (!anonRaw) missing.push(SUPABASE_ANON_KEY_VAR);

  // The check this module exists for.
  if (anonRaw && isSecretKeyKind(anonKind)) {
    critical.push(
      `${SUPABASE_ANON_KEY_VAR} contains a ${anonKind} key. NEXT_PUBLIC_ values are ` +
        `inlined into the browser bundle, so this key is being served to every visitor ` +
        `and bypasses Row Level Security. Replace it with the anon/publishable key and ` +
        `rotate the exposed one immediately.`
    );
  }

  const serviceRaw = process.env[SUPABASE_SERVICE_ROLE_KEY_VAR]?.trim();
  const serviceKind = classifySupabaseKey(serviceRaw);
  if (serviceRaw && !isSecretKeyKind(serviceKind) && serviceKind !== "unknown") {
    // Not dangerous, but the admin paths would silently be subject to RLS and
    // fail in confusing ways. Better to say so at boot.
    critical.push(
      `${SUPABASE_SERVICE_ROLE_KEY_VAR} looks like a ${serviceKind} key, not a service-role key.`
    );
  }

  // Catches the same mistake under any other public name, e.g. someone adding
  // NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY "just to test".
  for (const [name, value] of Object.entries(process.env)) {
    if (!name.startsWith("NEXT_PUBLIC_")) continue;
    if (name === SUPABASE_ANON_KEY_VAR) continue;
    if (isSecretKeyKind(classifySupabaseKey(value))) {
      critical.push(`${name} contains a Supabase secret key and is exposed to the browser.`);
    }
  }

  const usable = Boolean(url) && Boolean(anonRaw) && !isSecretKeyKind(anonKind);

  return {
    url,
    urlConfigured: Boolean(url),
    anonConfigured: Boolean(anonRaw),
    serviceRoleConfigured: Boolean(serviceRaw),
    usable,
    missing,
    critical
  };
}

let reported = false;

/**
 * Logs a one-time startup summary. Safe to call more than once (Next may
 * initialise several runtimes); only the first call emits, so logs stay
 * readable — same contract as validateAiEnvironment().
 */
export function validateSupabaseEnvironment(): SupabaseEnvReport {
  const report = inspectSupabaseEnvironment();
  if (reported) return report;
  reported = true;

  for (const message of report.critical) {
    console.error(`[LabDraft Auth] CRITICAL: ${message}`);
  }

  if (!report.usable) {
    if (report.missing.length > 0) {
      console.warn(
        `[LabDraft Auth] Supabase is not configured (missing: ${report.missing.join(", ")}). ` +
          `Accounts are disabled; guest generation, Code Studio and exports are unaffected.`
      );
    }
    return report;
  }

  console.log(
    `[LabDraft Auth] Supabase configured (${report.url})` +
      (report.serviceRoleConfigured ? " | service-role key present" : "")
  );
  return report;
}

/** Test seam — allows the one-time summary to be re-emitted. */
export function resetSupabaseEnvReporting(): void {
  reported = false;
}

/**
 * Non-throwing accessor for the two public values. Returns null when Supabase
 * is unconfigured, or when the anon slot holds a secret key.
 *
 * This is the variant the middleware uses. Middleware runs on *every* matched
 * request, including every guest page view, so a throw here would turn an
 * unconfigured (or misconfigured) deployment into a site-wide 500 — exactly
 * the failure mode lib/ai/env.ts was written to avoid. Callers that can
 * meaningfully degrade should prefer this over the throwing variant below.
 *
 * Deliberately avoids iterating `process.env`: this runs in the Edge runtime,
 * where the environment is a restricted proxy rather than a plain object.
 * Only direct, statically-named lookups are reliable there.
 */
export function getPublicSupabaseConfig(): { url: string; anonKey: string } | null {
  const { url } = readUrl();
  const anonKey = readPublicEnv().anonKey;

  if (!url || !anonKey) return null;
  if (isSecretKeyKind(classifySupabaseKey(anonKey))) return null;

  return { url, anonKey };
}

/**
 * Throwing accessor for the same two values. Call sites are the client
 * factories, which cannot produce a usable client without them; each is
 * reached only after a caller has opted into an auth-dependent path, so
 * throwing here can never break a guest flow.
 */
export function requirePublicSupabaseConfig(): { url: string; anonKey: string } {
  const config = getPublicSupabaseConfig();
  if (config) return config;

  const anonKey = readPublicEnv().anonKey;
  if (anonKey && isSecretKeyKind(classifySupabaseKey(anonKey))) {
    // Refuse to construct a client around a leaked secret key rather than
    // quietly shipping it to the browser.
    throw new Error(
      `${SUPABASE_ANON_KEY_VAR} contains a Supabase secret key. Refusing to start the ` +
        `browser client. Replace it with the anon/publishable key and rotate the exposed one.`
    );
  }

  throw new Error(
    `Supabase is not configured — set ${SUPABASE_URL_VAR} and ${SUPABASE_ANON_KEY_VAR}. ` +
      `See .env.example.`
  );
}
