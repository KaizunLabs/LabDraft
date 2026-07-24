import type { Metadata } from "next";
import type { ReactNode } from "react";

/**
 * The developer dashboard must never be indexed, even though it is already
 * useless without the shared secret (see lib/dev-auth.ts). robots.ts
 * disallows the path for crawlers that read it; this header is the
 * belt-and-braces version for those that do not.
 */
export const metadata: Metadata = {
  title: "Developer Dashboard",
  robots: { index: false, follow: false, nocache: true }
};

export default function DevLayout({ children }: { children: ReactNode }) {
  return children;
}
