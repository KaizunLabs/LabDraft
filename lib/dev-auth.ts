/**
 * Access control for the developer dashboard (/dev).
 *
 * LabDraft has no accounts (see docs/ARCHITECTURE.md — "Authentication
 * Flow: None"), so the dashboard is gated by a shared secret rather than by
 * a user session. Three deliberate properties:
 *
 *   1. **Off unless explicitly enabled.** With `DEV_DASHBOARD_TOKEN` unset —
 *      which is the default, and what production looks like unless someone
 *      opts in — the endpoint behaves as if it does not exist. There is no
 *      "development mode" bypass, because a preview deployment runs with
 *      NODE_ENV=production and would otherwise expose it.
 *   2. **404, never 401.** A wrong or missing token is answered exactly like
 *      an unknown route, so probing cannot even confirm the feature exists.
 *   3. **Constant-time comparison**, so a token cannot be recovered
 *      byte-by-byte from response timings.
 *
 * The token travels in a header, never a query string — query strings end up
 * in access logs, referrers and browser history.
 */
export const DEV_TOKEN_HEADER = "x-labdraft-dev-token";

export function devDashboardToken(): string | null {
  const configured = process.env.DEV_DASHBOARD_TOKEN?.trim();
  // A short token is treated as unset: it would be brute-forceable, and
  // silently accepting one would be worse than refusing to enable at all.
  return configured && configured.length >= 16 ? configured : null;
}

export function isDevDashboardEnabled(): boolean {
  return devDashboardToken() !== null;
}

function constantTimeEquals(a: string, b: string): boolean {
  // Compare over a fixed length so a length difference alone leaks nothing
  // beyond what the mismatch flag already carries.
  const length = Math.max(a.length, b.length);
  let mismatch = a.length === b.length ? 0 : 1;
  for (let i = 0; i < length; i++) {
    mismatch |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return mismatch === 0;
}

/** True only when the dashboard is enabled AND the request carries the
 *  configured token. Everything else — including "not enabled" — is false. */
export function isAuthorizedDevRequest(req: Request): boolean {
  const expected = devDashboardToken();
  if (!expected) return false;
  const supplied = req.headers.get(DEV_TOKEN_HEADER);
  if (!supplied) return false;
  return constantTimeEquals(supplied.trim(), expected);
}
