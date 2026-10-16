import type { User } from "@supabase/supabase-js";

import { getPublicSupabaseConfig } from "./env";
import { createClient } from "./server";

/**
 * Server-side session validation — the only place authorization decisions
 * are allowed to come from.
 *
 * Everything here goes through `supabase.auth.getUser()`, never
 * `getSession()`. The difference is the whole point of the module:
 *
 *   - `getSession()` reads the cookie and decodes it. It does not verify the
 *     signature against the auth server, so anything that can write a cookie
 *     can satisfy it. It is fine for deciding whether to render a "Sign in"
 *     button; it is never fine for deciding whether to return data.
 *   - `getUser()` revalidates the JWT with Supabase and returns null if the
 *     token is forged, expired or revoked.
 *
 * Client-side session state is treated as a UI hint with no authority at all.
 * A user editing their own JavaScript can make the browser believe anything;
 * none of it reaches these functions, because these functions re-derive the
 * user from the request cookies on the server every time.
 *
 * The result shape intentionally mirrors `SecurityDeny` in lib/api-security.ts
 * (`{ ok: true, ... } | { ok: false, status, error }`) so an auth check drops
 * into the existing route preflight chain as just one more step, with the same
 * `if (!result.ok) return jsonError(result.error, result.status)` handling the
 * other guards already use.
 */

export type AuthDeny = {
  ok: false;
  status: number;
  error: string;
};

export type AuthOk = {
  ok: true;
  user: User;
};

export type AuthResult = AuthOk | AuthDeny;

/** Generic on purpose — never reveals whether an account exists, whether a
 *  token was malformed, or why validation failed. */
const NOT_SIGNED_IN: AuthDeny = {
  ok: false,
  status: 401,
  error: "Please sign in to continue."
};

const EMAIL_NOT_VERIFIED: AuthDeny = {
  ok: false,
  status: 403,
  error: "Please verify your email address to continue."
};

const AUTH_UNAVAILABLE: AuthDeny = {
  ok: false,
  status: 503,
  error: "Sign-in is temporarily unavailable. Please try again shortly."
};

/**
 * Returns the verified user, or null when there is no valid session.
 *
 * Never throws. Callers that simply want to vary behaviour between guest and
 * signed-in — quota tier, whether to offer "save" — should use this, because
 * a guest is a normal, fully supported state on LabDraft rather than an
 * error. Callers guarding protected data should use `requireUser()` instead
 * so the denial is explicit.
 */
export async function getOptionalUser(): Promise<User | null> {
  if (!getPublicSupabaseConfig()) return null;

  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.getUser();
    if (error) return null;
    return data.user ?? null;
  } catch {
    // Unconfigured, unreachable, or malformed cookies. "No user" is the safe
    // interpretation: it denies protected features and leaves guest features
    // untouched.
    return null;
  }
}

/**
 * Requires a valid session, returning a deny result rather than throwing so
 * the caller decides how to respond (JSON error, redirect, hidden feature).
 *
 * Distinguishes "not signed in" (401) from "auth backend is down" (503):
 * telling a signed-in user to sign in again during a Supabase outage sends
 * them into a loop they cannot escape, and 503 is the honest answer.
 */
export async function requireUser(): Promise<AuthResult> {
  if (!getPublicSupabaseConfig()) return AUTH_UNAVAILABLE;

  let supabase: Awaited<ReturnType<typeof createClient>>;
  try {
    supabase = await createClient();
  } catch {
    return AUTH_UNAVAILABLE;
  }

  try {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) return NOT_SIGNED_IN;
    return { ok: true, user: data.user };
  } catch {
    return AUTH_UNAVAILABLE;
  }
}

/**
 * True when the account's email address has been confirmed.
 *
 * OAuth accounts (Google, GitHub) arrive pre-confirmed because the provider
 * already proved ownership, and magic-link accounts are confirmed by the act
 * of following the link. In practice this only gates email/password signups,
 * which is exactly the group where an unverified address is a real problem:
 * without this check anyone can register using someone else's address and
 * receive account state tied to it.
 */
export function isEmailVerified(user: User): boolean {
  return Boolean(user.email_confirmed_at ?? user.confirmed_at);
}

/**
 * Requires a valid session **and** a confirmed email address.
 *
 * This is the guard for anything that persists user data or spends real
 * resources. `requireUser()` remains correct for reads that are harmless
 * before verification.
 */
export async function requireVerifiedUser(): Promise<AuthResult> {
  const result = await requireUser();
  if (!result.ok) return result;
  if (!isEmailVerified(result.user)) return EMAIL_NOT_VERIFIED;
  return result;
}

/**
 * Which provider the user authenticated with ("google", "github", "email").
 *
 * Read from `app_metadata`, which only the auth server can write —
 * `user_metadata` is user-writable and must never be trusted for anything
 * that influences a decision.
 */
export function getAuthProvider(user: User): string | null {
  const provider = user.app_metadata?.provider;
  return typeof provider === "string" ? provider : null;
}
