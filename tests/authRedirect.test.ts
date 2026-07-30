import { describe, expect, it } from "vitest";

import { DEFAULT_REDIRECT, buildRedirectUrl, safeRedirectPath } from "@/lib/supabase/safe-redirect";

/**
 * Open-redirect regression suite.
 *
 * The `?next=` parameter on the auth callback is attacker-controlled and is
 * consumed at the exact moment a user has just signed in successfully — the
 * point at which they are most likely to trust whatever page appears. Every
 * vector below is a real, documented way of defeating a naive
 * `startsWith("/")` check, so each one is pinned here.
 *
 * Control characters are built with String.fromCharCode rather than written
 * as escapes, so the cases cannot be silently altered by an editor or a
 * copy/paste that normalises whitespace.
 */

const TAB = String.fromCharCode(9);
const NEWLINE = String.fromCharCode(10);
const CARRIAGE_RETURN = String.fromCharCode(13);
const NULL_BYTE = String.fromCharCode(0);

describe("safeRedirectPath — hostile input", () => {
  it("rejects protocol-relative URLs", () => {
    // The classic bypass: starts with "/", but browsers resolve it as an
    // absolute URL to another host.
    expect(safeRedirectPath("//evil.com")).toBe(DEFAULT_REDIRECT);
    expect(safeRedirectPath("//evil.com/path")).toBe(DEFAULT_REDIRECT);
    expect(safeRedirectPath("///evil.com")).toBe(DEFAULT_REDIRECT);
  });

  it("rejects backslash variants that browsers normalise to slashes", () => {
    expect(safeRedirectPath("/\\evil.com")).toBe(DEFAULT_REDIRECT);
    expect(safeRedirectPath("\\\\evil.com")).toBe(DEFAULT_REDIRECT);
    expect(safeRedirectPath("/\\/evil.com")).toBe(DEFAULT_REDIRECT);
  });

  it("rejects embedded control characters", () => {
    expect(safeRedirectPath("/" + TAB + "/evil.com")).toBe(DEFAULT_REDIRECT);
    expect(safeRedirectPath("/" + NEWLINE + "/evil.com")).toBe(DEFAULT_REDIRECT);
    expect(safeRedirectPath("/" + CARRIAGE_RETURN + "/evil.com")).toBe(DEFAULT_REDIRECT);
    expect(safeRedirectPath("/path" + NULL_BYTE)).toBe(DEFAULT_REDIRECT);
  });

  it("rejects absolute URLs regardless of scheme", () => {
    expect(safeRedirectPath("https://evil.com")).toBe(DEFAULT_REDIRECT);
    expect(safeRedirectPath("http://evil.com")).toBe(DEFAULT_REDIRECT);
    expect(safeRedirectPath("https://labdraft.in.evil.com")).toBe(DEFAULT_REDIRECT);
  });

  it("rejects non-http schemes that could execute or render content", () => {
    expect(safeRedirectPath("javascript:alert(1)")).toBe(DEFAULT_REDIRECT);
    expect(safeRedirectPath("data:text/html,<script>alert(1)</script>")).toBe(DEFAULT_REDIRECT);
    expect(safeRedirectPath("vbscript:msgbox(1)")).toBe(DEFAULT_REDIRECT);
  });

  it("rejects relative paths that are not rooted", () => {
    expect(safeRedirectPath("practical")).toBe(DEFAULT_REDIRECT);
    expect(safeRedirectPath("../etc/passwd")).toBe(DEFAULT_REDIRECT);
  });

  it("rejects empty, blank and non-string values", () => {
    expect(safeRedirectPath(null)).toBe(DEFAULT_REDIRECT);
    expect(safeRedirectPath(undefined)).toBe(DEFAULT_REDIRECT);
    expect(safeRedirectPath("")).toBe(DEFAULT_REDIRECT);
    expect(safeRedirectPath("   ")).toBe(DEFAULT_REDIRECT);
    expect(safeRedirectPath(42 as unknown as string)).toBe(DEFAULT_REDIRECT);
  });

  it("rejects absurdly long values", () => {
    expect(safeRedirectPath("/" + "a".repeat(600))).toBe(DEFAULT_REDIRECT);
  });

  it("uses the supplied fallback when rejecting", () => {
    expect(safeRedirectPath("//evil.com", "/practical")).toBe("/practical");
  });
});

describe("safeRedirectPath — legitimate input", () => {
  it("accepts internal LabDraft routes", () => {
    expect(safeRedirectPath("/")).toBe("/");
    expect(safeRedirectPath("/practical")).toBe("/practical");
    expect(safeRedirectPath("/code-studio")).toBe("/code-studio");
  });

  it("preserves query strings and fragments", () => {
    expect(safeRedirectPath("/practical?language=Python")).toBe("/practical?language=Python");
    expect(safeRedirectPath("/changelog#v1-0-6")).toBe("/changelog#v1-0-6");
    expect(safeRedirectPath("/code-studio?mode=generate#top")).toBe("/code-studio?mode=generate#top");
  });

  it("normalises traversal that stays within the origin", () => {
    // Resolves to "/practical" — safe, and returned in canonical form rather
    // than echoed back as written.
    expect(safeRedirectPath("/foo/../practical")).toBe("/practical");
  });

  it("keeps percent-encoded values internal", () => {
    // %2f is a literal slash in a path segment, not a separator, so this
    // stays on-origin and is allowed.
    expect(safeRedirectPath("/practical%2Ffoo")).toBe("/practical%2Ffoo");
  });
});

describe("buildRedirectUrl", () => {
  const CANONICAL = "https://labdraft.in";
  const REQUEST_ORIGIN = "http://localhost:3000";

  it("uses the canonical origin in production, ignoring the request origin", () => {
    // The request origin derives from a client-controllable Host header, so a
    // spoofed one must not influence where a signed-in user lands.
    const url = buildRedirectUrl("/practical", CANONICAL, "https://evil.com", false);
    expect(url.origin).toBe(CANONICAL);
    expect(url.pathname).toBe("/practical");
  });

  it("uses the request origin in development so localhost works", () => {
    const url = buildRedirectUrl("/practical", CANONICAL, REQUEST_ORIGIN, true);
    expect(url.origin).toBe(REQUEST_ORIGIN);
  });

  it("never lets a hostile path escape the trusted origin", () => {
    for (const hostile of ["//evil.com", "https://evil.com", "/\\evil.com"]) {
      const url = buildRedirectUrl(hostile, CANONICAL, REQUEST_ORIGIN, false);
      expect(url.origin).toBe(CANONICAL);
      expect(url.pathname).toBe("/");
    }
  });
});
