import "server-only";

import { jsonError } from "@/lib/api-security";
import { distributedLimitsRequired } from "@/lib/rate-limit-store";
import {
  type Capability,
  type CapabilityResult,
  type UsageToday,
  type Viewer,
  EMPTY_USAGE,
  can
} from "./capabilities";
import { getUsageToday, getViewer } from "./viewer";
import {
  type RateLimitSubject,
  getUsageForSubject,
  readDeviceIdFromRequest,
  resolveRateLimitSubject,
  usageUnavailable
} from "./usage";

/**
 * The single authorization path (requirement 2).
 *
 * Every protected endpoint calls `guard()` and nothing else. No route reads
 * `role`, compares a tier, or decides for itself what a guest may do — the
 * whole policy lives in lib/auth/capabilities.ts and the whole enforcement
 * lives here.
 *
 * The rule this enforces is not stylistic. Permission logic duplicated across
 * endpoints drifts: one route is updated when a tier changes and three are
 * not, and the ones that were missed fail *open*. Funnelling every check
 * through one function means a policy change has exactly one place to land,
 * and a new endpoint cannot accidentally ship with no check at all — it has
 * no other way to obtain a Viewer.
 *
 * What a guard returns is everything a handler needs downstream: the verified
 * viewer, today's usage, and the rate-limit subject to record against. That
 * is deliberate — handlers that had to re-derive any of those would be one
 * step away from re-deriving the authorization decision too.
 */

export type GuardOk = {
  ok: true;
  viewer: Viewer;
  usage: UsageToday;
  subject: RateLimitSubject;
};

export type GuardDenied = {
  ok: false;
  status: number;
  error: string;
  /** Stable machine-readable code so the UI can choose its own wording. */
  code: string;
};

export type GuardResult = GuardOk | GuardDenied;

export type GuardOptions = {
  /**
   * Capability the caller must hold. Omit for endpoints that only need to
   * know *who* is asking (an authenticated read whose RLS policy is the real
   * control).
   */
  capability?: Capability;
  /**
   * Require a signed-in user regardless of capability. Redundant when a
   * capability is supplied that guests do not hold, but explicit for reads.
   */
  requireAuth?: boolean;
  /**
   * Load today's usage. Off by default: a quota lookup is a database round
   * trip, and most endpoints (save, favourite, list) are not quota-bearing.
   * Only the generation paths need it.
   */
  withUsage?: boolean;
};

function denyFrom(result: CapabilityResult): GuardDenied | null {
  if (result.allowed) return null;
  return { ok: false, status: result.status, error: result.message, code: result.reason };
}

/**
 * Resolves the caller and authorises them.
 *
 * Never throws: every failure is expressed as a GuardDenied so handlers have
 * exactly one branch to write.
 */
export async function guard(req: Request, options: GuardOptions = {}): Promise<GuardResult> {
  const viewer = await getViewer();
  const deviceId = viewer.userId ? null : await readDeviceIdFromRequest(req);
  const subject = resolveRateLimitSubject(req, viewer, deviceId);

  if (options.requireAuth && !viewer.userId) {
    return {
      ok: false,
      status: 401,
      error: "Please sign in to continue.",
      code: "requires_account"
    };
  }

  if (options.capability) {
    const denial = denyFrom(can(viewer, options.capability));
    if (denial) return denial;
  }

  let usage: UsageToday = EMPTY_USAGE;
  if (options.withUsage) {
    // Signed-in usage is authoritative in Postgres; guests are counted in the
    // shared KV/memory store against their rate-limit subject.
    let readFailed = false;
    const counts = viewer.userId
      ? await getUsageToday(viewer, () => { readFailed = true; })
      : await getUsageForSubject(viewer, subject);
    if (!counts || (readFailed && distributedLimitsRequired)) return usageUnavailable();
    usage = counts;
  }

  return { ok: true, viewer, usage, subject };
}

/** Turns a denial into the response shape the rest of the API uses. */
export function guardResponse(denied: GuardDenied): Response {
  return apiError(denied.error, denied.status, denied.code);
}

export type ActionGuardOk = { ok: true; viewer: Viewer };
export type ActionGuardResult = ActionGuardOk | GuardDenied;

/**
 * Guard for Server Actions.
 *
 * Server Actions receive no Request object, so the rate-limit subject (which
 * needs the device cookie and client IP) cannot be resolved the same way. The
 * dashboard's mutations — favourite, delete, restore — are not quota-bearing,
 * so that is not a gap: nothing here consumes an allowance.
 *
 * It runs the *same* capability check as `guard()` against the same matrix.
 * That is the whole point — a Server Action is another entry point into the
 * application, and giving it its own permission logic would be exactly the
 * duplication requirement 2 forbids. If a capability changes, both paths
 * change together because both call `can()`.
 */
export async function guardAction(options: GuardOptions = {}): Promise<ActionGuardResult> {
  const viewer = await getViewer();

  if (options.requireAuth && !viewer.userId) {
    return {
      ok: false,
      status: 401,
      error: "Please sign in to continue.",
      code: "requires_account"
    };
  }

  if (options.capability) {
    const denial = denyFrom(can(viewer, options.capability));
    if (denial) return denial;
  }

  return { ok: true, viewer };
}

// ─────────────────────────────────────────────────────────────────────────
// Response envelope
// ─────────────────────────────────────────────────────────────────────────
//
// One shape for every endpoint in this API (requirement 7).
//
// The error key stays a plain `error` string rather than a nested object,
// because lib/api-client.ts's readApiResponse() — which every existing client
// call already goes through — reads `body.error`. Keeping that contract means
// the new endpoints work with the existing client helper instead of needing a
// parallel one. `code` is added alongside it, not in place of it.

export type ApiMeta = {
  page: number;
  perPage: number;
  total: number;
  totalPages: number;
  hasMore: boolean;
};

export function apiSuccess<T>(data: T, meta?: ApiMeta, status = 200): Response {
  const body: { data: T; meta?: ApiMeta } = { data };
  if (meta) body.meta = meta;
  return withNoStore(Response.json(body, { status }));
}

export function apiError(message: string, status: number, code = "error"): Response {
  return withNoStore(Response.json({ error: message, code }, { status }));
}

/** Same cache posture as the existing routes — these responses are per-user. */
function withNoStore(response: Response): Response {
  response.headers.set("Cache-Control", "no-store, max-age=0");
  response.headers.set("Pragma", "no-cache");
  response.headers.set("Expires", "0");
  return response;
}

export { jsonError };
