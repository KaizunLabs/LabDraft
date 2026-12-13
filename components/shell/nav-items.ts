import {
  About,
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

export type NavGroupId = "create" | "work" | "bottom";

export type NavItem = {
  label: string;
  href: string;
  icon: LucideIcon;
  group: NavGroupId;
  /**
   * When set, the item is active only on an exact pathname match.
   */
  exact?: boolean;
  /**
   * Search params that must be present for the item to read as active.
   */
  params?: Record<string, string>;
};

export type NavGroup = {
  id: NavGroupId;
  title: string;
  items: readonly NavItem[];
};

export const CREATE_ITEMS: readonly NavItem[] = [
  {
    label: "Engineering Lab Manual",
    href: "/practical?type=programming",
    icon: ProgrammingLab,
    group: "create",
    params: { type: "programming" }
  },
  {
    label: "General Lab Manual",
    href: "/practical?type=general",
    icon: GeneralLab,
    group: "create",
    params: { type: "general" }
  },
  {
    label: "Code Studio",
    href: "/code-studio",
    icon: CodeStudio,
    group: "create",
    exact: true
  }
] as const;

export const WORK_ITEMS: readonly NavItem[] = [
  {
    label: "Dashboard",
    href: "/dashboard",
    icon: Dashboard,
    group: "work",
    exact: true
  },
  {
    label: "Library",
    href: "/dashboard/practicals",
    icon: Library,
    group: "work"
  },
  {
    label: "Favourites",
    href: "/dashboard/practicals?favorites=true",
    icon: Favourites,
    group: "work",
    params: { favorites: "true" }
  },
  {
    label: "Plan and billing",
    href: "/dashboard/billing",
    icon: Settings,
    group: "work"
  }
] as const;

export const BOTTOM_ITEMS: readonly NavItem[] = [
  {
    label: "Plans",
    href: "/pricing",
    icon: Library,
    group: "bottom"
  },
  {
    label: "Home",
    href: "/",
    icon: Home,
    group: "bottom",
    exact: true
  },
  {
    label: "About",
    href: "/about",
    icon: About,
    group: "bottom"
  },
  {
    label: "Settings",
    href: "/dashboard/settings",
    icon: Settings,
    group: "bottom"
  },
  {
    label: "Feedback",
    href: "/feedback",
    icon: Feedback,
    group: "bottom"
  }
] as const;

export const NAV_ITEMS: readonly NavItem[] = [
  ...CREATE_ITEMS,
  ...WORK_ITEMS,
  ...BOTTOM_ITEMS
] as const;

export const NAV_GROUPS: readonly NavGroup[] = [
  { id: "create", title: "CREATE", items: CREATE_ITEMS },
  { id: "work", title: "YOUR WORK", items: WORK_ITEMS },
  { id: "bottom", title: "MORE", items: BOTTOM_ITEMS }
] as const;

/**
 * Whether `item` is the one representing the current location.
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

  // Special handling for /practical defaults:
  // Engineering Lab Manual (type=programming) is the default when no ?type= param is set on /practical.
  if (itemPath === "/practical" && item.params?.type === "programming" && !searchParams.has("type")) {
    return true;
  }

  // An item WITHOUT params must not claim the route when a sibling's
  // discriminating param is present.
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

