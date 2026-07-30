import {
  CodeStudio,
  Dashboard,
  Favourites,
  Feedback,
  GeneralLab,
  Home,
  Library,
  ProgrammingLab,
  Settings,
  type LucideIcon
} from "@/lib/icons";
// Reused rather than hand-writing "?type=general": these builders own the
// canonical param names (lib/deep-link.ts), so the sidebar cannot drift out of
// step with what the page's parser accepts.
import { buildCodeStudioHref, buildGeneralHref, buildProgrammingHref } from "@/lib/search-index";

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
 * The sidebar, in the order the design specifies.
 *
 * Sign in / Sign up is deliberately NOT here — it is session-dependent and
 * renders through SidebarAuthBlock, which sits between Settings and Feedback
 * in the rendered list. Putting it in this array would mean the shell had to
 * special-case one entry while mapping.
 */
export const NAV_ITEMS: readonly NavItem[] = [
  { label: "Home", href: "/", icon: Home, exact: true },
  { label: "Dashboard", href: "/dashboard", icon: Dashboard, exact: true },
  { label: "Code Studio", href: buildCodeStudioHref({}), icon: CodeStudio },
  {
    label: "Programming Lab Manual",
    href: buildProgrammingHref({}),
    icon: ProgrammingLab,
    params: { type: "programming" }
  },
  {
    label: "General Lab Manual",
    href: buildGeneralHref({}),
    icon: GeneralLab,
    params: { type: "general" }
  },
  { label: "Library", href: "/dashboard/practicals", icon: Library },
  {
    label: "Favourites",
    href: "/dashboard/practicals?favorites=true",
    icon: Favourites,
    params: { favorites: "true" }
  },
  // NOTE: /dashboard/settings does not exist yet — this item is in the order
  // the design specifies, but the route is unbuilt and will 404 until it is.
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
