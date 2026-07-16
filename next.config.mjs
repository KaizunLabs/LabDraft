const isDev = process.env.NODE_ENV === "development";

function buildContentSecurityPolicy() {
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
      "https://va.vercel-scripts.com"
    ],
    "style-src": ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
    "font-src": ["'self'", "https://fonts.gstatic.com", "data:"],
    // data:/blob: cover the logo-upload preview and client-side PDF/DOCX
    // generation; nothing loads images from external hosts.
    "img-src": ["'self'", "data:", "blob:"],
    "connect-src": ["'self'", "https://vitals.vercel-insights.com"],
    "frame-src": ["'none'"],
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
  { key: "Content-Security-Policy", value: buildContentSecurityPolicy() }
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  compress: true,
  experimental: {
    instrumentationHook: true,
    // pdf-parse v2 is ESM-only via pdfjs-dist; webpack's RSC bundling breaks
    // its module init ("Object.defineProperty called on non-object"). Load it
    // from node_modules at runtime instead of bundling it.
    serverComponentsExternalPackages: ["pdf-parse"]
  },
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
