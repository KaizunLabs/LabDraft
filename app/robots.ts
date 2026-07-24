import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site-config";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      // /dev is the developer dashboard — gated by a shared secret, but kept
      // out of crawlers' hands as well (see lib/dev-auth.ts).
      disallow: ["/api/", "/admin/", "/dev"]
    },
    sitemap: `${SITE_URL}/sitemap.xml`
  };
}
