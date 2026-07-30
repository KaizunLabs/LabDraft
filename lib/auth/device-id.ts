import "server-only";

import { createHmac, randomBytes, timingSafeEqual } from "crypto";

/**
 * Signed device identifier — the middle tier of abuse control.
 *
 * ## Why this exists
 *
 * Guests have no account, so the only key available for a per-day quota is
 * the IP address. That breaks badly in LabDraft's actual audience: Indian
 * campus networks and mobile carriers sit behind CGNAT, so hundreds of
 * students share one public IP. A 15/day IP quota would give an entire
 * college fifteen generations between them, while one person with a VPN
 * bypasses it in seconds. The limit would punish exactly the users it is
 * meant to serve and barely inconvenience the ones it is meant to stop.
 *
 * A signed cookie fixes the false-positive half of that problem: every
 * browser on the shared network gets its own bucket.
 *
 * ## What this is NOT
 *
 * This is **not** an identity, and it is **not** unforgeable in any useful
 * sense. Anyone can clear the cookie or open a private window and get a fresh
 * quota. That is a deliberate, accepted limit — the goal is to stop casual
 * over-use and to avoid collective lockout, not to defeat a determined
 * attacker.
 *
 * The signature therefore does one narrow job: it stops a client from
 * *choosing* its own device id. Without it, an abuser could send a new
 * random `__ld_did` value on every request and get unlimited quota with no
 * effort at all — strictly easier than clearing cookies. With it, forging a
 * value requires the server secret.
 *
 * The remaining defences are unchanged and still carry the real weight: the
 * per-IP minute/hour limits and the global daily AI budget in
 * lib/rate-limit-store.ts, neither of which a cookie can influence.
 */

const COOKIE_NAME = "__ld_did";

/** ~13 months, so a returning student keeps their bucket across a semester. */
export const DEVICE_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 400;

const ID_BYTES = 16;
/** Truncated HMAC. 128 bits is far beyond what forging this is worth. */
const SIGNATURE_LENGTH = 32;

export { COOKIE_NAME as DEVICE_COOKIE_NAME };

/**
 * Absent secret disables the device tier entirely rather than falling back to
 * an unsigned cookie. An unsigned identifier is worse than none: it looks
 * like a control while being client-chosen, so quota accounting would appear
 * to work while granting anyone unlimited allowance.
 */
function deviceSecret(): string | null {
  const secret = process.env.DEVICE_ID_SECRET?.trim();
  if (!secret) return null;
  // A short secret is brute-forceable offline against a single observed
  // cookie, so treat it as unset rather than pretending it protects anything.
  return secret.length >= 32 ? secret : null;
}

export function isDeviceTrackingConfigured(): boolean {
  return deviceSecret() !== null;
}

function sign(id: string, secret: string): string {
  return createHmac("sha256", secret).update(id).digest("base64url").slice(0, SIGNATURE_LENGTH);
}

/** Constant-time compare so a signature cannot be recovered byte-by-byte. */
function signaturesMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  // timingSafeEqual throws on length mismatch, which would itself leak the
  // length — check it separately and keep the comparison constant-time for
  // the case that matters.
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

/** Mints a fresh signed identifier. Format: `<id>.<signature>`. */
export function createDeviceId(): string | null {
  const secret = deviceSecret();
  if (!secret) return null;

  const id = randomBytes(ID_BYTES).toString("base64url");
  return `${id}.${sign(id, secret)}`;
}

/**
 * Returns the device id from a cookie value, or null when it is absent,
 * malformed, or carries a bad signature.
 *
 * Fails closed: an invalid value is treated exactly like no value, so a
 * tampered cookie falls through to the IP tier rather than being honoured.
 */
export function readDeviceId(cookieValue: string | undefined | null): string | null {
  const secret = deviceSecret();
  if (!secret || !cookieValue) return null;

  const separator = cookieValue.lastIndexOf(".");
  if (separator <= 0) return null;

  const id = cookieValue.slice(0, separator);
  const signature = cookieValue.slice(separator + 1);
  if (!id || !signature) return null;

  if (!signaturesMatch(signature, sign(id, secret))) return null;
  return id;
}

/**
 * Cookie attributes.
 *
 * httpOnly because nothing in the browser needs to read this — keeping it out
 * of JavaScript means an XSS bug cannot harvest or rewrite device ids.
 * `sameSite: "lax"` rather than "strict" so the cookie survives arriving via
 * an external link, which is how most students reach the site.
 */
export function deviceCookieOptions(isProduction: boolean) {
  return {
    name: COOKIE_NAME,
    httpOnly: true,
    sameSite: "lax" as const,
    secure: isProduction,
    path: "/",
    maxAge: DEVICE_COOKIE_MAX_AGE_SECONDS
  };
}
