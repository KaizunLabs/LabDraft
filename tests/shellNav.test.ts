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
    expect(activeLabels("/")).toEqual(["Home"]);
    expect(activeLabels("/dashboard")).toEqual(["Dashboard"]);
    expect(activeLabels("/code-studio")).toEqual(["Code Studio"]);
    expect(activeLabels("/feedback")).toEqual(["Feedback"]);
  });

  it("does not let Home match every route as a path prefix", () => {
    // "/" is a prefix of everything; Home is exact-only for this reason.
    expect(activeLabels("/feedback")).not.toContain("Home");
    expect(activeLabels("/code-studio")).not.toContain("Home");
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

  it("separates the two lab manuals on the shared /practical pathname", () => {
    expect(activeLabels("/practical", "type=programming")).toEqual(["Programming Lab Manual"]);
    expect(activeLabels("/practical", "type=general")).toEqual(["General Lab Manual"]);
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

  it("lists the nine static destinations in the specified order", () => {
    expect(NAV_ITEMS.map((i) => i.label)).toEqual([
      "Home",
      "Dashboard",
      "Code Studio",
      "Programming Lab Manual",
      "General Lab Manual",
      "Library",
      "Favourites",
      "Settings",
      "Feedback"
    ]);
  });
});
