import { describe, expect, it } from "vitest";

import { NAV_ITEMS, isNavItemActive } from "@/components/shell/nav-items";

/**
 * Active-state logic for the app-shell sidebar.
 *
 * Worth testing directly because two pairs of items are genuinely ambiguous and
 * the rules that separate them are not obvious from the markup:
 *
 *   - Library and Favourites share the /dashboard/practicals PATHNAME and are
 *     told apart only by ?favorites=true.
 *   - Programming Lab and General Lab share /practical and are told apart only
 *     by ?type=.
 *   - Dashboard (/dashboard) is a path PREFIX of Library
 *     (/dashboard/practicals), so it needs exact matching or it lights up on
 *     both.
 *
 * The signed-out browser cannot exercise any of this — every /dashboard route
 * redirects to login — so it is covered here instead.
 */
function activeLabels(pathname: string, search = ""): string[] {
  const params = new URLSearchParams(search);
  return NAV_ITEMS.filter((i) => isNavItemActive(i, pathname, params)).map((i) => i.label);
}

describe("sidebar active state", () => {
  it("marks exactly one item on each unambiguous route", () => {
    expect(activeLabels("/dashboard")).toEqual(["Dashboard"]);
    expect(activeLabels("/dashboard/settings")).toEqual(["Settings"]);
    expect(activeLabels("/feedback")).toEqual(["Feedback"]);
  });

  it("marks nothing on routes the header owns", () => {
    // Home, the lab manuals and Code Studio moved to the top nav. The sidebar
    // must not light up on them — it no longer contains them at all.
    expect(activeLabels("/")).toEqual([]);
    expect(activeLabels("/code-studio")).toEqual([]);
    expect(activeLabels("/practical", "type=programming")).toEqual([]);
  });

  it("does not let Dashboard stay lit on its nested Library route", () => {
    const labels = activeLabels("/dashboard/practicals");
    expect(labels).toContain("Library");
    expect(labels).not.toContain("Dashboard");
  });

  it("separates Library from Favourites on the shared pathname", () => {
    expect(activeLabels("/dashboard/practicals")).toEqual(["Library"]);
    expect(activeLabels("/dashboard/practicals", "favorites=true")).toEqual(["Favourites"]);
  });

  it("marks a detail route under Library", () => {
    expect(activeLabels("/dashboard/practicals/abc123")).toEqual(["Library"]);
  });

  it("never marks two items at once on any nav destination", () => {
    for (const item of NAV_ITEMS) {
      const [path, search = ""] = item.href.split("?");
      expect(activeLabels(path, search).length).toBeLessThanOrEqual(1);
    }
  });

  it("marks each item active on its own href", () => {
    for (const item of NAV_ITEMS) {
      const [path, search = ""] = item.href.split("?");
      expect(activeLabels(path, search)).toEqual([item.label]);
    }
  });

  it("lists only the destinations the header does not carry", () => {
    // Home / Code Studio / both lab manuals live in the top nav now; repeating
    // them here would put two routes to the same place on one screen.
    expect(NAV_ITEMS.map((i) => i.label)).toEqual([
      "Dashboard",
      "Library",
      "Favourites",
      "Settings",
      "Feedback"
    ]);
  });
});
