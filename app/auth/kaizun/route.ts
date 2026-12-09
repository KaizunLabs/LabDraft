import { type NextRequest, NextResponse } from "next/server";
import { SITE_URL } from "@/lib/site-config";
import { createClient } from "@/lib/supabase/server";
import { requirePublicSupabaseConfig } from "@/lib/supabase/env";
import { safeRedirectPath } from "@/lib/supabase/safe-redirect";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const origin = new URL(SITE_URL);
  const target = safeRedirectPath(url.searchParams.get("next"), "/dashboard");
  const next = target === "/" || target.startsWith("/auth/") ? "/dashboard" : target;
  const send = (destination: URL) => NextResponse.redirect(destination, {
    status: 303,
    headers: { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" },
  });
  const fallback = new URL("/auth/login", origin);
  fallback.searchParams.set("next", next);
  if (process.env.KAIZUN_SSO_ENABLED !== "true") return send(new URL(next, origin));
  if (request.headers.get("host")?.toLowerCase() !== origin.host) {
    const canonical = new URL("/auth/kaizun", origin);
    canonical.searchParams.set("next", next);
    return send(canonical);
  }

  try {
    const client = await createClient();
    const { data: { user } } = await client.auth.getUser();
    if (user) return send(new URL(next, origin));
    const callback = new URL("/auth/callback", origin);
    if (next !== "/dashboard") callback.searchParams.set("next", next);
    const { data, error } = await client.auth.signInWithOAuth({
      provider: "custom:kaizun-labs",
      options: { redirectTo: callback.href, skipBrowserRedirect: true },
    });
    if (!error && data.url) {
      const upstream = new URL(data.url);
      if (upstream.origin === new URL(requirePublicSupabaseConfig().url).origin &&
        upstream.pathname === "/auth/v1/authorize" && !upstream.username && !upstream.password && !upstream.hash) {
        return send(upstream);
      }
    }
  } catch { /* The ordinary login stays available if Kaizun sign-in cannot start. */ }
  fallback.searchParams.set("notice", "kaizun");
  return send(fallback);
}
