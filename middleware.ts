import { NextRequest, NextResponse } from "next/server";

import { createDeviceId, DEVICE_COOKIE_NAME, deviceCookieOptions, readDeviceId } from "@/lib/auth/device-id";
import { updateSession } from "@/lib/supabase/middleware";

// SESSION_ID regenerates per dev restart — evicts chunks cached with immutable headers in dev mode
const SESSION_ID = Date.now().toString(36);

/**
 * Two independent concerns, composed rather than merged.
 *
 * 1. **Supabase session refresh** (all environments). Runs first because it
 *    owns the response object: `updateSession` writes refreshed auth cookies
 *    onto the NextResponse it builds internally, and that exact instance must
 *    be the one returned. Constructing a fresh `NextResponse.next()` anywhere
 *    below would discard those cookies and log users out at random — so the
 *    dev logic layers onto `response`, and never replaces it.
 *
 * 2. **Dev-only cache invalidation** (unchanged behaviour). Same three-branch
 *    shape as before auth existed: production does nothing, an already-marked
 *    dev session does nothing, and a fresh dev session gets `Clear-Site-Data`
 *    plus the marker cookie.
 *
 *    `Clear-Site-Data: "cache"` is scoped to the cache only — it does not
 *    clear cookies or storage, so it cannot evict the auth session. If that
 *    value is ever broadened to `"*"` or `"cookies"`, every dev sign-in will
 *    be destroyed on the next navigation. Leave it as `"cache"`.
 *
 * The matcher is deliberately unchanged from its pre-auth form. Narrowing or
 * widening it would alter which requests receive the dev cache headers, which
 * is exactly the kind of incidental behaviour change this phase must avoid.
 * `/api` staying excluded is intentional and safe: route handlers do not rely
 * on middleware for auth — each one validates independently with
 * `requireUser()` (lib/supabase/session.ts), which is the stronger position
 * anyway, since middleware must never be the only thing standing between a
 * request and protected data.
 */
export async function middleware(request: NextRequest) {
  const response = await updateSession(request);
  const path = request.nextUrl.pathname;
  if (request.method === "GET" && (path === "/practical" || path === "/code-studio") &&
      !request.cookies.getAll().some(({ name }) => name.startsWith("sb-")) &&
      !await readDeviceId(request.cookies.get(DEVICE_COOKIE_NAME)?.value)) {
    const device = await createDeviceId();
    if (device) {
      response.cookies.set({ ...deviceCookieOptions(process.env.NODE_ENV === "production"), value: device });
      response.headers.set("Cache-Control", "private, no-store");
    }
  }

  if (process.env.NODE_ENV !== "development") return response;
  if (request.cookies.get("__dev_sess")?.value === SESSION_ID) return response;

  response.headers.set("Clear-Site-Data", '"cache"');
  response.cookies.set("__dev_sess", SESSION_ID, { path: "/", httpOnly: true, sameSite: "strict" });
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|_next/webpack-hmr|api).*)"],
};
