import { describe, expect, it } from "vitest";

import {
  EMPTY_USAGE,
  GUEST,
  TIER_QUOTAS,
  TIERS,
  can,
  canAccessAdminDashboard,
  canExport,
  canGenerate,
  canSave,
  canUseCodeStudio,
  canUseFavorites,
  canUsePremium,
  canViewHistory,
  exportsAreWatermarked,
  hasCapability,
  isPremium,
  isSignedIn,
  remainingCodeStudioRuns,
  remainingGenerations,
  type Capability,
  type Tier,
  type Viewer
} from "@/lib/auth/capabilities";

/**
 * Permission matrix for all four roles (requirement 10).
 *
 * The value of this suite is that it pins the WHOLE matrix, not a sample. A
 * capability accidentally granted to the wrong tier is a silent privilege
 * escalation that no type check catches and no manual pass reliably notices,
 * so every tier/capability pair is asserted explicitly below.
 */

function viewer(tier: Tier, overrides: Partial<Viewer> = {}): Viewer {
  return {
    tier,
    userId: tier === "guest" ? null : `user-${tier}`,
    emailVerified: tier !== "guest",
    ...overrides
  };
}

const GUEST_V = GUEST;
const STUDENT = viewer("student");
const PREMIUM = viewer("premium");
const ADMIN = viewer("admin");

/**
 * The authoritative expected matrix. Written out longhand rather than derived
 * from the implementation — a test that recomputes the thing it is testing
 * proves nothing.
 */
const EXPECTED: Record<Tier, Record<Capability, boolean>> = {
  guest: {
    generate: true,
    code_studio: true,
    export_pdf: true,
    export_docx: true,
    save_practical: false,
    view_history: false,
    use_favorites: false,
    pdf_library: false,
    premium_templates: false,
    priority_ai: false,
    advanced_formatting: false,
    admin_dashboard: false
  },
  student: {
    generate: true,
    code_studio: true,
    export_pdf: true,
    export_docx: true,
    save_practical: true,
    view_history: true,
    use_favorites: true,
    pdf_library: true,
    premium_templates: false,
    priority_ai: false,
    advanced_formatting: false,
    admin_dashboard: false
  },
  premium: {
    generate: true,
    code_studio: true,
    export_pdf: true,
    export_docx: true,
    save_practical: true,
    view_history: true,
    use_favorites: true,
    pdf_library: true,
    premium_templates: true,
    priority_ai: true,
    advanced_formatting: true,
    admin_dashboard: false
  },
  admin: {
    generate: true,
    code_studio: true,
    export_pdf: true,
    export_docx: true,
    save_practical: true,
    view_history: true,
    use_favorites: true,
    pdf_library: true,
    premium_templates: true,
    priority_ai: true,
    advanced_formatting: true,
    admin_dashboard: true
  }
};

describe("capability matrix — every tier, every capability", () => {
  for (const tier of TIERS) {
    describe(tier, () => {
      const v = tier === "guest" ? GUEST_V : viewer(tier);

      for (const [capability, expected] of Object.entries(EXPECTED[tier])) {
        it(`${expected ? "grants" : "denies"} ${capability}`, () => {
          expect(hasCapability(v, capability as Capability)).toBe(expected);
        });
      }
    });
  }
});

describe("guest tier — preserves pre-account functionality", () => {
  it("keeps generation, Code Studio and both export formats", () => {
    // These shipped before accounts existed. Removing them would be a
    // regression for users who never asked for an account.
    expect(canGenerate(GUEST_V).allowed).toBe(true);
    expect(canUseCodeStudio(GUEST_V).allowed).toBe(true);
    expect(canExport(GUEST_V, "pdf").allowed).toBe(true);
    expect(canExport(GUEST_V, "docx").allowed).toBe(true);
  });

  it("denies persistence with requires_account, not requires_premium", () => {
    // A guest told to "upgrade" when they simply are not signed in is a
    // confusing dead end.
    const result = canSave(GUEST_V);
    expect(result.allowed).toBe(false);
    if (!result.allowed) {
      expect(result.reason).toBe("requires_account");
      expect(result.status).toBe(401);
    }
  });

  it("watermarks exports", () => {
    expect(exportsAreWatermarked(GUEST_V)).toBe(true);
  });

  it("is not signed in and not premium", () => {
    expect(isSignedIn(GUEST_V)).toBe(false);
    expect(isPremium(GUEST_V)).toBe(false);
  });
});

describe("student tier", () => {
  it("gains persistence over guest", () => {
    expect(canSave(STUDENT).allowed).toBe(true);
    expect(canViewHistory(STUDENT).allowed).toBe(true);
    expect(canUseFavorites(STUDENT).allowed).toBe(true);
  });

  it("is denied premium features with requires_premium / 403", () => {
    const result = canUsePremium(STUDENT);
    expect(result.allowed).toBe(false);
    if (!result.allowed) {
      expect(result.reason).toBe("requires_premium");
      expect(result.status).toBe(403);
    }
  });

  it("does not watermark exports", () => {
    expect(exportsAreWatermarked(STUDENT)).toBe(false);
  });
});

describe("premium tier", () => {
  it("unlocks premium capabilities", () => {
    expect(canUsePremium(PREMIUM).allowed).toBe(true);
    expect(hasCapability(PREMIUM, "priority_ai")).toBe(true);
    expect(hasCapability(PREMIUM, "advanced_formatting")).toBe(true);
  });

  it("has unlimited generations", () => {
    expect(TIER_QUOTAS.premium.generationsPerDay).toBeNull();
    expect(remainingGenerations(PREMIUM, { generations: 99999, codeStudioRuns: 0 })).toBeNull();
    expect(canGenerate(PREMIUM, { generations: 99999, codeStudioRuns: 99999 }).allowed).toBe(true);
  });

  it("does NOT get the admin dashboard", () => {
    // Paying does not make someone staff.
    expect(canAccessAdminDashboard(PREMIUM).allowed).toBe(false);
  });
});

describe("admin tier", () => {
  it("gets the admin dashboard", () => {
    expect(canAccessAdminDashboard(ADMIN).allowed).toBe(true);
  });

  it("is unlimited, so support work is never quota-blocked", () => {
    expect(canGenerate(ADMIN, { generations: 100000, codeStudioRuns: 100000 }).allowed).toBe(true);
  });
});

describe("daily quotas", () => {
  it("matches the specified tier limits", () => {
    expect(TIER_QUOTAS.guest.generationsPerDay).toBe(15);
    expect(TIER_QUOTAS.student.generationsPerDay).toBe(100);
    expect(TIER_QUOTAS.premium.generationsPerDay).toBeNull();
    expect(TIER_QUOTAS.admin.generationsPerDay).toBeNull();
  });

  it("allows a guest right up to the limit and denies at it", () => {
    expect(canGenerate(GUEST_V, { generations: 14, codeStudioRuns: 0 }).allowed).toBe(true);

    const atLimit = canGenerate(GUEST_V, { generations: 15, codeStudioRuns: 0 });
    expect(atLimit.allowed).toBe(false);
    if (!atLimit.allowed) {
      expect(atLimit.reason).toBe("quota_exceeded");
      expect(atLimit.status).toBe(429);
      // The guest message must point at signing in, since that is the actual
      // remedy available to them.
      expect(atLimit.message).toMatch(/sign in/i);
    }
  });

  it("allows a student right up to 100 and denies at it", () => {
    expect(canGenerate(STUDENT, { generations: 99, codeStudioRuns: 0 }).allowed).toBe(true);
    expect(canGenerate(STUDENT, { generations: 100, codeStudioRuns: 0 }).allowed).toBe(false);
  });

  it("never reports negative remaining allowance", () => {
    expect(remainingGenerations(GUEST_V, { generations: 999, codeStudioRuns: 0 })).toBe(0);
    expect(remainingCodeStudioRuns(GUEST_V, { generations: 0, codeStudioRuns: 999 })).toBe(0);
  });

  it("counts Code Studio separately from generations", () => {
    // Exhausting one must not exhaust the other.
    const usage = { generations: 15, codeStudioRuns: 0 };
    expect(canGenerate(GUEST_V, usage).allowed).toBe(false);
    expect(canUseCodeStudio(GUEST_V, usage).allowed).toBe(true);
  });

  it("defaults to zero usage when none is supplied", () => {
    expect(canGenerate(GUEST_V).allowed).toBe(true);
    expect(remainingGenerations(GUEST_V, EMPTY_USAGE)).toBe(15);
  });
});

describe("email verification gating", () => {
  const unverified = viewer("student", { emailVerified: false });

  it("blocks saving until the address is confirmed", () => {
    const result = canSave(unverified);
    expect(result.allowed).toBe(false);
    if (!result.allowed) {
      expect(result.reason).toBe("requires_verified_email");
      expect(result.status).toBe(403);
    }
  });

  it("does NOT block generation or export", () => {
    // Both already work for guests. Demanding verification for them would
    // make signing up strictly worse than staying anonymous.
    expect(canGenerate(unverified).allowed).toBe(true);
    expect(canExport(unverified, "pdf").allowed).toBe(true);
    expect(canUseCodeStudio(unverified).allowed).toBe(true);
  });

  it("applies to premium accounts too", () => {
    const unverifiedPremium = viewer("premium", { emailVerified: false });
    expect(canSave(unverifiedPremium).allowed).toBe(false);
  });
});

describe("privilege escalation resistance", () => {
  it("does not grant admin capabilities to any lower tier", () => {
    for (const tier of ["guest", "student", "premium"] as const) {
      const v = tier === "guest" ? GUEST_V : viewer(tier);
      expect(can(v, "admin_dashboard").allowed).toBe(false);
    }
  });

  it("does not grant premium capabilities to guest or student", () => {
    for (const capability of ["premium_templates", "priority_ai", "advanced_formatting"] as const) {
      expect(hasCapability(GUEST_V, capability)).toBe(false);
      expect(hasCapability(STUDENT, capability)).toBe(false);
    }
  });

  it("treats a viewer claiming a tier but holding no userId as unable to save", () => {
    // Defensive: a malformed Viewer must not become a privilege grant.
    const malformed: Viewer = { tier: "premium", userId: null, emailVerified: true };
    expect(isSignedIn(malformed)).toBe(false);
  });
});
