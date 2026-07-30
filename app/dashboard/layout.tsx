import type { Metadata } from "next";
import type { ReactNode } from "react";

/**
 * Never indexed. The dashboard is per-user and behind auth, so a crawler can
 * only ever see the signed-out redirect — indexing it would put a useless
 * entry in search results pointing at a login wall.
 */
export const metadata: Metadata = {
  title: "Dashboard",
  robots: { index: false, follow: false, nocache: true }
};

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return children;
}
