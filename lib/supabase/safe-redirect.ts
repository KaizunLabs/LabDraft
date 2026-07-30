/**
 * Open-redirect protection for the auth flow.
 *
 * The `?next=` parameter on /auth/callback is fully attacker-controlled: a
 * phishing link can put anything there, and the victim arrives at it having
 * *just successfully signed in*, which is the moment they are least
 * suspicious and most likely to re-enter a credential. A naive check turns
 * the sign-in flow into a credible credential-harvesting redirector hosted
 * on labdraft.in.
 *
 * The rule enforced here: the value must resolve to a path on this origin
 * and nothing else. Anything that does not is discarded and replaced with a
 * safe default — never echoed back, never "sanitised and used".
 *
 * Validation is layered, because every individual check below has a known
 * bypass and only the combination is sound:
 *
 *   1. `//evil.com` — protocol-relative; browsers treat it as absolute, so a
 *      bare `startsWith("/")` test passes it straight through. This is the
 *      single most common open-redirect bug.
 *   2. `/\evil.com` — browsers normalise backslashes to forward slashes,
 *      recreating case 1 after the check has run. All backslashes are
 *      rejected outright.
 *   3. Leading tab/newline/other control characters — stripped by browsers
 *      during URL parsing, again recreating case 1. All C0 controls and DEL
 *      are rejected.
 *   4. `https://evil.com`, `javascript:alert(1)`, `data:text/html,...` — any
 *      value carrying its own scheme. Rejected by requiring a leading "/",
 *      and again by the origin check in step 5.
 *   5. Everything else — resolved against a throwaway base origin. If the
 *      result does not land on that exact origin, it escaped, and it is
 *      rejected regardless of how it managed to. This is the authoritative
 *      check; steps 1-4 exist so that malformed input never reaches a URL
 *      parser whose normalisation rules differ from the browser's.
 *
 * The return value is the *re-serialised* path from the parser, not the
 * caller's original string, so any exotic-but-safe encoding is normalised to
 * one canonical form before it is used.
 */

/** Where a rejected or absent target lands. Must itself be a safe internal path. */
export const DEFAULT_REDIRECT = "/";

/**
 * Bounds the work done on hostile input and keeps absurd values out of the
 * Location header. Real internal paths are far below this.
 */
const MAX_REDIRECT_LENGTH = 512;

/**
 * Any origin works — it is thrown away. A loopback literal is used rather
 * than the real site URL so that a bug in this function can never
 * accidentally produce a *live external* URL; the worst case is a link to
 * nowhere.
 */
const RESOLUTION_BASE = "http://127.0.0.1";

/** Highest C0 control code point (U+001F). Tab, LF and CR are all below it. */
const LAST_C0_CONTROL = 0x1f;
/** DEL (U+007F). */
const DELETE_CHARACTER = 0x7f;

/**
 * True when the string contains any C0 control character or DEL.
 *
 * Implemented as a code-point scan rather than a regular expression on
 * purpose. The equivalent character class has to be written with escape
 * sequences, and an earlier revision of this file ended up with the *raw*
 * control bytes embedded in the source instead — which made the file read as
 * binary to grep and would have been effectively invisible in review. A
 * mangled character class here is an open redirect, so the version that
 * cannot be mangled wins over the more idiomatic one.
 */
function containsControlCharacter(value: string): boolean {
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code <= LAST_C0_CONTROL || code === DELETE_CHARACTER) return true;
  }
  return false;
}

/**
 * Returns a path that is guaranteed to be internal to this site, or
 * `fallback` when the candidate cannot be proven safe.
 *
 * Fails closed by design: anything unrecognised becomes the fallback. It is
 * always correct to send a freshly signed-in user to the home page; it is
 * never correct to send them somewhere an attacker chose.
 */
export function safeRedirectPath(
  candidate: string | null | undefined,
  fallback: string = DEFAULT_REDIRECT
): string {
  if (typeof candidate !== "string") return fallback;

  const value = candidate.trim();
  if (!value || value.length > MAX_REDIRECT_LENGTH) return fallback;

  // (3) Control characters — browsers strip these while parsing, so a value
  // that looks inert here can become protocol-relative in the address bar.
  if (containsControlCharacter(value)) return fallback;

  // (2) Backslashes — normalised to "/" by browsers.
  if (value.includes("\\")) return fallback;

  // (4) Must be a rooted path, which rules out every scheme-bearing value
  // and every same-directory relative path.
  if (!value.startsWith("/")) return fallback;

  // (1) Protocol-relative.
  if (value.startsWith("//")) return fallback;

  // (5) Authoritative check: resolve and confirm it never left the base.
  let resolved: URL;
  try {
    resolved = new URL(value, RESOLUTION_BASE);
  } catch {
    return fallback;
  }

  if (resolved.origin !== RESOLUTION_BASE) return fallback;

  // Re-serialise rather than returning the caller's string, so the value
  // handed to the Location header is the parser's canonical form.
  const normalized = `${resolved.pathname}${resolved.search}${resolved.hash}`;

  // Paranoia: the parser should never produce these, but the cost of
  // checking is nil and the cost of being wrong is an open redirect.
  if (!normalized.startsWith("/") || normalized.startsWith("//")) return fallback;

  return normalized;
}

/**
 * Builds the absolute URL to redirect to after auth.
 *
 * `requestOrigin` is used only as a development convenience. It must never be
 * derived from a client-supplied Host / X-Forwarded-Host header in
 * production: those are attacker-controllable, and trusting them lets someone
 * poison the post-login destination. In production the canonical SITE_URL is
 * used instead, which is configuration, not input.
 *
 * The path component always goes through safeRedirectPath first, so the
 * result is "trusted origin + proven-internal path" by construction.
 */
export function buildRedirectUrl(
  path: string | null | undefined,
  canonicalOrigin: string,
  requestOrigin: string,
  isDevelopment: boolean
): URL {
  const safePath = safeRedirectPath(path);
  const base = isDevelopment ? requestOrigin : canonicalOrigin;

  try {
    return new URL(safePath, base);
  } catch {
    // A malformed canonical origin is a deployment error, not user input.
    // Falling back to the request origin keeps auth working rather than
    // hard-failing the callback.
    return new URL(safePath, requestOrigin);
  }
}
