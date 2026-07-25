import { describe, expect, it } from "vitest";
import { APP_VERSION } from "@/lib/app-version";
import {
  CURRENT_VERSION,
  RELEASES,
  ROADMAP,
  ROADMAP_STATUS_LABEL,
  ROADMAP_STATUS_ORDER,
  roadmapByStatus,
  type RoadmapStatus
} from "@/lib/release-notes";

/**
 * The /changelog page renders entirely from this data, so its invariants are
 * what keep the page correct as releases are added by editing one file.
 */

describe("releases", () => {
  it("lists unique versions", () => {
    const versions = RELEASES.map((r) => r.version);
    expect(new Set(versions).size).toBe(versions.length);
  });

  it("is ordered newest-first by semver", () => {
    const toParts = (v: string) => v.split(".").map(Number);
    for (let i = 1; i < RELEASES.length; i++) {
      const prev = toParts(RELEASES[i - 1].version);
      const cur = toParts(RELEASES[i].version);
      expect(prev.length).toBe(3);
      // Strictly descending: prev must sort after cur.
      expect(prev.join(".") === cur.join(".") ? 0 : prev > cur ? 1 : -1).toBe(1);
    }
  });

  it("gives every release a title and at least one highlight", () => {
    for (const release of RELEASES) {
      expect(release.title.trim().length).toBeGreaterThan(0);
      expect(release.highlights.length).toBeGreaterThan(0);
      expect(release.highlights.every((h) => h.trim().length > 0)).toBe(true);
    }
  });

  it("uses ISO dates (or explicit null) that parse", () => {
    for (const release of RELEASES) {
      if (release.date === null) continue;
      expect(release.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(Number.isNaN(Date.parse(release.date))).toBe(false);
    }
  });

  it("includes the currently-deployed version, badged via APP_VERSION", () => {
    expect(CURRENT_VERSION).toBe(APP_VERSION);
    expect(RELEASES.some((r) => r.version === CURRENT_VERSION)).toBe(true);
    // Exactly one release matches, so exactly one "Current" badge renders.
    expect(RELEASES.filter((r) => r.version === CURRENT_VERSION).length).toBe(1);
  });
});

describe("roadmap", () => {
  it("uses only known statuses", () => {
    const known = new Set<RoadmapStatus>(ROADMAP_STATUS_ORDER);
    for (const item of ROADMAP) expect(known.has(item.status)).toBe(true);
  });

  it("labels every status column", () => {
    for (const status of ROADMAP_STATUS_ORDER) {
      expect(ROADMAP_STATUS_LABEL[status].trim().length).toBeGreaterThan(0);
    }
  });

  it("has unique item titles and partitions cleanly by status", () => {
    const titles = ROADMAP.map((i) => i.title);
    expect(new Set(titles).size).toBe(titles.length);
    const partitioned = ROADMAP_STATUS_ORDER.reduce((total, s) => total + roadmapByStatus(s).length, 0);
    expect(partitioned).toBe(ROADMAP.length);
  });

  it("has at least one completed and one planned item", () => {
    expect(roadmapByStatus("completed").length).toBeGreaterThan(0);
    expect(roadmapByStatus("planned").length).toBeGreaterThan(0);
  });
});
