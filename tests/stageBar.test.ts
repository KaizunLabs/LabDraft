import { describe, expect, it } from "vitest";

import { STAGE_INDEX, STAGES } from "@/components/ui/stage-map";
import type { PracticalStep } from "@/components/PracticalStepper";

/**
 * The five-to-four mapping between the generator's real step state and the
 * four stages the design draws.
 *
 * Worth pinning down: the underlying flow has a "count" (single/multiple) step
 * that the bar does not draw — it collapses into Details. A naive
 * `STAGES.findIndex(s => s.id === current)` returns -1 for "count", which
 * renders the bar completely empty at exactly the moment a user is choosing
 * single vs bulk. This asserts every step maps somewhere sensible.
 */
describe("StageBar step mapping", () => {
  const ALL_STEPS: PracticalStep[] = ["mode", "count", "details", "generate", "export"];

  it("maps every PracticalStep to a drawn stage", () => {
    for (const step of ALL_STEPS) {
      const idx = STAGE_INDEX[step];
      expect(idx, `step "${step}" has no stage`).toBeTypeOf("number");
      expect(idx).toBeGreaterThanOrEqual(0);
      expect(idx).toBeLessThan(STAGES.length);
    }
  });

  it("collapses the undrawn 'count' step into Details", () => {
    expect(STAGE_INDEX.count).toBe(STAGE_INDEX.details);
    expect(STAGES[STAGE_INDEX.count].label).toBe("Details");
  });

  it("never regresses as the flow advances", () => {
    const order = ALL_STEPS.map((s) => STAGE_INDEX[s]);
    for (let i = 1; i < order.length; i++) {
      expect(order[i]).toBeGreaterThanOrEqual(order[i - 1]);
    }
  });

  it("draws four stages in the specified order", () => {
    expect(STAGES.map((s) => s.label)).toEqual(["Mode", "Details", "Generate", "Export"]);
  });

  it("puts the first and last steps at the ends of the bar", () => {
    expect(STAGE_INDEX.mode).toBe(0);
    expect(STAGE_INDEX.export).toBe(STAGES.length - 1);
  });
});
