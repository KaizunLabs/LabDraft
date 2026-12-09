import { describe, expect, it, vi, beforeEach } from "vitest";
import fs from "node:fs";
import path from "node:path";

/**
 * Middleware auth cookie clearing — regression suite.
 *
 * The session desync bug occurred because the middleware ignored the return
 * value from `getUser()` — it only caught thrown exceptions. When a refresh
 * token was revoked (e.g. global sign-out from another device), `getUser()`
 * returned `{ error }` without throwing, and the stale `sb-*` cookies
 * survived on the response. The browser retained them, making the client
 * shell believe the user was still signed in while Server Components saw
 * no session and redirected to `/auth/login`.
 *
 * The middleware deletes stale session cookies when an error is present.
 *
 * These tests verify the fix at two levels:
 *   1. Source-level: the middleware source must contain the error-inspection
 *      and cookie-clearing patterns.
 *   2. Contract-level: a mock-based test exercises the updateSession function
 *      to verify cookies are actually cleared on auth error.
 */

// ─────────────────────────────────────────────────────────────────────────────
// Level 1 — Source code contract verification
// ─────────────────────────────────────────────────────────────────────────────
describe("Middleware source — auth error cookie clearing", () => {
  const middlewarePath = path.join(process.cwd(), "lib/supabase/middleware.ts");
  const source = fs.readFileSync(middlewarePath, "utf-8");

  it("inspects the error return from getUser()", () => {
    // The middleware must destructure { error } from getUser(), not discard it
    expect(source).toContain("const { error } = await supabase.auth.getUser()");
  });

  it("clears session cookies when getUser() returns an error", () => {
    // The middleware must have an `if (error)` block that deletes cookies
    expect(source).toContain("if (error)");
    expect(source).toContain("SUPABASE_SESSION_COOKIE.test(cookie.name)");
    expect(source).toContain("response.cookies.delete(cookie.name)");
  });

  it("still catches thrown exceptions for network failures", () => {
    // The try/catch must survive — thrown exceptions (network failures) are
    // different from returned errors (auth failures) and must degrade
    // gracefully rather than crashing the page
    expect(source).toContain("} catch {");
  });

  it("does not log token values, refresh tokens, or cookie contents", () => {
    // Security: the middleware must never log sensitive auth material.
    // console.log/warn/error of token content would be a credential leak.
    const lines = source.split("\n");
    for (const line of lines) {
      const trimmed = line.trim();
      // Skip comment lines
      if (trimmed.startsWith("//") || trimmed.startsWith("*")) continue;
      // Active code lines must not log cookie values or tokens
      if (trimmed.includes("console.log") || trimmed.includes("console.warn")) {
        expect(trimmed).not.toMatch(/cookie\.value|access_token|refresh_token|\.jwt/i);
      }
    }
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Level 2 — Contract-level mock tests
// ─────────────────────────────────────────────────────────────────────────────

// Mock the Supabase env config before importing updateSession
vi.mock("@/lib/supabase/env", () => ({
  getPublicSupabaseConfig: vi.fn(() => ({
    url: "https://test.supabase.co",
    anonKey: "test-anon-key"
  }))
}));

// Track what setAll receives and what getUser returns
let mockGetUserResult: { data: { user: unknown }; error: unknown };
let mockSetAllCalls: Array<Array<{ name: string; value: string; options?: unknown }>>;

vi.mock("@supabase/ssr", () => ({
  createServerClient: (_url: string, _key: string, options: any) => {
    // Capture setAll for inspection
    mockSetAllCalls = [];
    const originalSetAll = options.cookies.setAll;

    return {
      auth: {
        getUser: vi.fn(async () => {
          if (mockGetUserResult === ("THROW_NETWORK_ERROR" as any)) {
            throw new Error("Network failure");
          }
          return mockGetUserResult;
        }),
        onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } }))
      }
    };
  }
}));

// Minimal NextRequest/NextResponse mocks
class MockCookieStore {
  private cookies: Map<string, string>;

  constructor(initial: Record<string, string> = {}) {
    this.cookies = new Map(Object.entries(initial));
  }

  getAll() {
    return Array.from(this.cookies.entries()).map(([name, value]) => ({ name, value }));
  }

  get(name: string) {
    const value = this.cookies.get(name);
    return value !== undefined ? { name, value } : undefined;
  }

  set(name: string, value: string) {
    this.cookies.set(name, value);
  }

  has(name: string) {
    return this.cookies.has(name);
  }

  delete(name: string) {
    this.cookies.delete(name);
  }
}

class MockNextRequest {
  cookies: MockCookieStore;
  url: string;

  constructor(cookieEntries: Record<string, string> = {}) {
    this.cookies = new MockCookieStore(cookieEntries);
    this.url = "https://labdraft.in/dashboard";
  }
}

const deletedCookies: string[] = [];

vi.mock("next/server", () => ({
  NextResponse: {
    next: vi.fn(({ request }: { request: any }) => {
      const responseCookies = new MockCookieStore();
      return {
        cookies: {
          set: (name: string, value: string, options?: any) => {
            responseCookies.set(name, value);
          },
          delete: (name: string) => {
            deletedCookies.push(name);
            responseCookies.delete(name);
          },
          getAll: () => responseCookies.getAll(),
          get: (name: string) => responseCookies.get(name)
        },
        headers: new Map()
      };
    })
  }
}));

describe("updateSession — cookie clearing on auth error", () => {
  beforeEach(() => {
    deletedCookies.length = 0;
  });

  it("clears stale session chunks and preserves an ongoing PKCE verifier", async () => {
    const { updateSession } = await import("@/lib/supabase/middleware");

    mockGetUserResult = {
      data: { user: null },
      error: { message: "Invalid Refresh Token: Refresh Token Not Found", status: 400, code: "refresh_token_not_found" }
    };

    const request = new MockNextRequest({
      "sb-test-auth-token.0": "chunk0",
      "sb-test-auth-token.1": "chunk1",
      "sb-test-auth-token-code-verifier": "pending-verifier",
      "__dev_sess": "abc123"
    });

    await updateSession(request as any);

    // sb-* cookies must be deleted
    expect(deletedCookies).toContain("sb-test-auth-token.0");
    expect(deletedCookies).toContain("sb-test-auth-token.1");
    expect(deletedCookies).not.toContain("sb-test-auth-token-code-verifier");
    // Non-sb cookies must NOT be deleted
    expect(deletedCookies).not.toContain("__dev_sess");
  });

  it("does not delete a verifier when it is the only Auth cookie", async () => {
    const { updateSession } = await import("@/lib/supabase/middleware");
    mockGetUserResult = { data: { user: null }, error: { code: "session_not_found" } };
    await updateSession(new MockNextRequest({ "sb-test-auth-token-code-verifier": "pending-verifier" }) as any);
    expect(deletedCookies).toHaveLength(0);
  });

  it("preserves cookies when getUser() succeeds", async () => {
    const { updateSession } = await import("@/lib/supabase/middleware");

    mockGetUserResult = {
      data: { user: { id: "user-123", email: "test@example.com" } },
      error: null
    };

    const request = new MockNextRequest({
      "sb-test-auth-token.0": "chunk0",
      "sb-test-auth-token.1": "chunk1"
    });

    await updateSession(request as any);

    // No cookies should be deleted on success
    expect(deletedCookies).toHaveLength(0);
  });

  it("does not crash when getUser() throws (network failure)", async () => {
    const { updateSession } = await import("@/lib/supabase/middleware");

    // Make getUser throw by setting the result to a special sentinel
    // that the mock will detect
    mockGetUserResult = "THROW_NETWORK_ERROR" as any;

    const request = new MockNextRequest({
      "sb-test-auth-token.0": "chunk0"
    });

    // Must not throw — degrade gracefully
    const response = await updateSession(request as any);
    expect(response).toBeDefined();

    // Cookies should NOT be cleared on network failure (we can't distinguish
    // "session invalid" from "Supabase unreachable")
    expect(deletedCookies).toHaveLength(0);
  });
});
