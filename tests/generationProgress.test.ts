import { describe, expect, it } from "vitest";
import {
  GENERATION_PRESETS,
  getGenerationPreset,
  projectStages,
  STAGE_TIMING,
  type GenerationPresetId
} from "@/lib/generation-stages";

/**
 * The shared Generation Progress surface. The component is presentational —
 * everything that decides what a user is told lives in the preset data and
 * `projectStages`, so that is what is tested here.
 */

const presetIds = Object.keys(GENERATION_PRESETS) as GenerationPresetId[];

describe("presets", () => {
  it.each(presetIds)("%s has stages and a hold point inside them", (id) => {
    const preset = getGenerationPreset(id);
    expect(preset.stages.length).toBeGreaterThan(1);
    expect(preset.holdAt).toBeGreaterThanOrEqual(0);
    expect(preset.holdAt).toBeLessThan(preset.stages.length);
  });

  it.each(presetIds)("%s uses unique stage ids and non-empty labels", (id) => {
    const preset = getGenerationPreset(id);
    const ids = preset.stages.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(preset.stages.every((s) => s.label.trim().length > 0)).toBe(true);
  });

  it("narrates the programming lab's real work, in order", () => {
    expect(getGenerationPreset("programming-lab").stages.map((s) => s.label)).toEqual([
      "Generating Theory",
      "Generating Algorithm",
      "Generating Code",
      "Generating Screenshots",
      "Generating Observations",
      "Building Practical"
    ]);
  });

  it("does not claim an algorithm on a general (non-programming) practical", () => {
    const labels = getGenerationPreset("general-practical").stages.map((s) => s.label);
    expect(labels).not.toContain("Generating Algorithm");
    expect(labels).not.toContain("Generating Code");
  });

  it("keeps the export stages the document pipeline actually has", () => {
    expect(getGenerationPreset("export").stages.map((s) => s.label)).toEqual([
      "Building Practical",
      "Rendering PDF",
      "Preparing Download"
    ]);
  });

  it("never lets a waiting bar reach 100%", () => {
    expect(STAGE_TIMING.holdCeiling).toBeLessThan(1);
    expect(STAGE_TIMING.holdCeiling).toBeGreaterThan(0.5);
  });
});

describe("projectStages", () => {
  const preset = getGenerationPreset("programming-lab");

  it("marks earlier stages done, the current one active, the rest pending", () => {
    const view = projectStages(preset, 2, 0.5, false);
    expect(view.map((s) => s.state)).toEqual(["done", "done", "active", "pending", "pending", "pending"]);
    expect(view[1].progress).toBe(1);
    expect(view[2].progress).toBe(0.5);
    expect(view[3].progress).toBe(0);
  });

  it("completes every stage once the pass has finished", () => {
    const view = projectStages(preset, 5, 1, true);
    expect(view.every((s) => s.state === "done" && s.progress === 1)).toBe(true);
  });

  it("clamps out-of-range progress rather than overflowing a bar", () => {
    expect(projectStages(preset, 0, 4, false)[0].progress).toBe(1);
    expect(projectStages(preset, 0, -2, false)[0].progress).toBe(0);
  });
});
