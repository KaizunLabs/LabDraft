// @next/env is CommonJS, and this package is ESM ("type": "module" in
// package.json), so the named export is not statically analysable — it must
// be reached through the default export.
import nextEnv from "@next/env";

const isDev = process.env.NODE_ENV === "development";

// next.config.mjs is evaluated early, and whether .env.local has been read by
// then is not a guarantee worth relying on — the CSP below is derived from
// NEXT_PUBLIC_SUPABASE_URL, and silently losing it would emit a policy that
// blocks every auth request in production. Loading explicitly is idempotent
// (Next calls the same function itself) and makes the ordering certain.
nextEnv.loadEnvConfig(process.cwd());

/**
 * Origin of the configured Supabase project, or null when unset.
 *
 * Derived from the environment rather than hardcoded so the project ref does
 * not live in source, and so preview/staging deployments pointing at a
 * different project get the right policy automatically. Returning null when
 * unset keeps the CSP exactly as it is today for a deployment without auth.
 */
function supabaseOrigin() {
  const raw = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

function buildContentSecurityPolicy(checkout = false) {
  const supabase = supabaseOrigin();
  const paddleCdn = checkout ? ["https://cdn.paddle.com"] : [];
  const directives = {
    "default-src": ["'self'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
    "frame-ancestors": ["'none'"],
    "object-src": ["'none'"],
    // Only origins that are actually loaded belong here. Google ads/GTM/GA
    // entries were removed (nothing loads them — analytics is Vercel's);
    // re-add specific origins only when those integrations are built.
    "script-src": [
      "'self'",
      "'unsafe-inline'",
      ...(isDev ? ["'unsafe-eval'"] : []),
      "https://va.vercel-scripts.com",
      ...paddleCdn
    ],
    "style-src": ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com", ...paddleCdn],
    "font-src": ["'self'", "https://fonts.gstatic.com", "data:"],
    // data:/blob: cover the logo-upload preview and client-side PDF/DOCX
    // generation; nothing loads images from external hosts.
    "img-src": ["'self'", "data:", "blob:"],
    // The Supabase origin is required for auth: sign-in, token refresh and
    // every PostgREST query are XHR/fetch calls to it, and `connect-src
    // 'self'` alone blocks all of them. Added only when configured, and
    // scoped to the exact project origin — never a https://*.supabase.co
    // wildcard, which would let any Supabase project on the internet be a
    // valid exfiltration target for this page.
    //
    // No wss: entry: Realtime is not used. Add one here if it ever is.
    "connect-src": [
      "'self'", "https://vitals.vercel-insights.com", ...(supabase ? [supabase] : []), ...paddleCdn,
      ...(checkout ? ["https://api.paddle.com", "https://buy.paddle.com", "https://create-checkout.paddle.com",
        "https://checkout-service.paddle.com", "https://checkout.paddle.com", "https://public.profitwell.com"] : [])
    ],
    "frame-src": checkout ? ["https://buy.paddle.com", "https://checkout.paddle.com"] : ["'none'"],
    "worker-src": ["'self'", "blob:"],
    "manifest-src": ["'self'"]
  };

  const parts = Object.entries(directives).map(([key, values]) => `${key} ${values.join(" ")}`);
  if (!isDev) {
    parts.push("upgrade-insecure-requests");
  }
  return parts.join("; ");
}

const globalSecurityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value:
      "camera=(), microphone=(), geolocation=(), payment=(), usb=(), magnetometer=(), gyroscope=(), accelerometer=()"
  },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
  { key: "Origin-Agent-Cluster", value: "?1" },
  // Auth turns a downgrade attack into a session-theft attack: once a session
  // cookie exists, a single plaintext request on a hostile network is enough
  // to lift it. HSTS removes that window by refusing http for this host
  // outright, before any request is sent.
  //
  // Production only — a dev server on http://localhost would otherwise pin
  // itself to https in the browser and become unreachable, and the pin
  // survives long after the flag is removed.
  //
  // `preload` is deliberately NOT set. It is a one-way door: submission to
  // the browser preload list is slow to reverse and applies to every current
  // and future subdomain. Opt in later, once every subdomain is known to be
  // https-only.
  ...(isDev
    ? []
    : [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }]),
  { key: "Content-Security-Policy", value: buildContentSecurityPolicy() }
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  compress: true,
  // ExcelJS reads uploads in Node. Keep unzipper's optional S3 integration out of the bundle.
  serverExternalPackages: ["exceljs"],
  async headers() {
    const headers = [
      {
        source: "/:path*",
        headers: globalSecurityHeaders
      },
      {
        source: "/api/:path*",
        headers: [
          { key: "Cache-Control", value: "no-store, max-age=0" },
          { key: "Pragma", value: "no-cache" },
          { key: "Expires", value: "0" }
        ]
      },
      {
        source: "/checkout",
        headers: [
          { key: "Content-Security-Policy", value: buildContentSecurityPolicy(true) },
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "Cache-Control", value: "no-store, max-age=0" }
        ]
      }
    ];

    // Long-lived immutable caching is only safe in production, where these
    // filenames are content-hashed. In dev, /_next/static/chunks/webpack.js and
    // friends keep stable names while their contents change on every rebuild —
    // caching them for a year makes the browser replay a stale webpack runtime
    // against a fresh module graph, which throws
    // "TypeError: Cannot read properties of undefined (reading 'call')".
    // Next already sends no-store for these in dev; leave it alone.
    if (!isDev) {
      headers.push(
        {
          source: "/_next/static/:path*",
          headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }]
        },
        {
          source: "/:path*\\.(ico|png|jpg|jpeg|gif|webp|svg|woff|woff2)",
          headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }]
        }
      );
    }

    return headers;
  }
};

export default nextConfig;
