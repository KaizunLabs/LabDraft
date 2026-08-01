import {
  Dashboard,
  Favourites,
  Feedback,
  Library,
  Settings,
  type LucideIcon
} from "@/lib/icons";

export type NavItem = {
  label: string;
  href: string;
  icon: LucideIcon;
  /**
   * When set, the item is active only on an exact pathname match. Used for
   * hrefs that are a prefix of another item's href — without it, /dashboard
   * would light up while the user is on /dashboard/practicals.
   */
  exact?: boolean;
  /**
   * Search params that must be present for the item to read as active. Library
   * and Favourites share the /dashboard/practicals pathname and are told apart
   * only by ?favorites=true.
   */
  params?: Record<string, string>;
};

/**
 * The sidebar's destinations.
 *
 * Deliberately only what the HEADER does not already carry. Home, the two lab
 * manuals and Code Studio moved up to the top nav; repeating them here would
 * put two routes to the same place on screen at once. What is left is the
 * signed-in workspace — everything the header has no room for.
 *
 * Sign in is not here either: it is session-dependent and now lives in the
 * header beside the theme toggle.
 */
export const NAV_ITEMS: readonly NavItem[] = [
  { label: "Dashboard", href: "/dashboard", icon: Dashboard, exact: true },
  { label: "Library", href: "/dashboard/practicals", icon: Library },
  {
    label: "Favourites",
    href: "/dashboard/practicals?favorites=true",
    icon: Favourites,
    params: { favorites: "true" }
  },
  { label: "Settings", href: "/dashboard/settings", icon: Settings },
  { label: "Feedback", href: "/feedback", icon: Feedback }
] as const;

/**
 * Whether `item` is the one representing the current location.
 *
 * Kept as a pure function so it is trivially testable and so the sidebar and
 * the mobile drawer cannot disagree about what "active" means.
 */
export function isNavItemActive(
  item: NavItem,
  pathname: string,
  searchParams: URLSearchParams
): boolean {
  const itemPath = item.href.split("?")[0];

  const pathMatches = item.exact
    ? pathname === itemPath
    : pathname === itemPath || pathname.startsWith(`${itemPath}/`);
  if (!pathMatches) return false;

  // An item WITHOUT params must not claim the route when a sibling's
  // discriminating param is present — otherwise Library stays lit on
  // /dashboard/practicals?favorites=true, alongside Favourites.
  if (!item.params) {
    return !siblingParamKeys(item).some((key) => searchParams.has(key));
  }

  return Object.entries(item.params).every(([k, v]) => searchParams.get(k) === v);
}

/** Param keys used by other items that share this item's pathname. */
function siblingParamKeys(item: NavItem): string[] {
  const itemPath = item.href.split("?")[0];
  const keys = new Set<string>();
  for (const other of NAV_ITEMS) {
    if (other === item) continue;
    if (other.href.split("?")[0] !== itemPath) continue;
    for (const k of Object.keys(other.params ?? {})) keys.add(k);
  }
  return [...keys];
}
