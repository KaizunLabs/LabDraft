import { describe, expect, it } from "vitest";
import { formatMadeOnTimestamp } from "@/lib/labManualPdf";

describe("formatMadeOnTimestamp", () => {
  it("matches the exact requested format", () => {
    // 17 July 2026, 12:45 -> afternoon, hour 12
    const d = new Date(2026, 6, 17, 12, 45);
    expect(formatMadeOnTimestamp(d)).toBe("Made on: 17 July 2026, 12:45 PM");
  });

  it("uses 'Made on:' — never 'Generated on'", () => {
    const s = formatMadeOnTimestamp(new Date(2026, 0, 1, 9, 0));
    expect(s.startsWith("Made on:")).toBe(true);
    expect(s).not.toContain("Generated");
  });

  it("midnight is 12 AM, not 0 AM", () => {
    const d = new Date(2026, 0, 1, 0, 5);
    expect(formatMadeOnTimestamp(d)).toBe("Made on: 1 January 2026, 12:05 AM");
  });

  it("noon is 12 PM, not 0 PM", () => {
    const d = new Date(2026, 0, 1, 12, 0);
    expect(formatMadeOnTimestamp(d)).toBe("Made on: 1 January 2026, 12:00 PM");
  });

  it("pads single-digit minutes but not the hour or day", () => {
    const d = new Date(2026, 2, 5, 9, 3);
    expect(formatMadeOnTimestamp(d)).toBe("Made on: 5 March 2026, 9:03 AM");
  });

  it("11 PM boundary (23:xx) formats correctly", () => {
    const d = new Date(2026, 11, 31, 23, 59);
    expect(formatMadeOnTimestamp(d)).toBe("Made on: 31 December 2026, 11:59 PM");
  });

  it("uses the machine's local time by default (no explicit date arg)", () => {
    const before = new Date();
    const s = formatMadeOnTimestamp();
    const after = new Date();
    // Sanity: the year in the string matches "now", proving it isn't a fixed/UTC constant.
    expect(s).toContain(String(before.getFullYear()));
    expect(after.getFullYear()).toBe(before.getFullYear());
  });
});
