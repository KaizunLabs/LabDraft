/**
 * The generator's step vocabulary.
 *
 * Lived in PracticalStepper.tsx until StageBar replaced that component
 * everywhere; it belongs with the stage logic rather than with a deleted
 * presentation.
 */
export type PracticalStep = "mode" | "count" | "details" | "generate" | "export";

/**
 * The mapping between the generator's real step state and the four stages the
 * design draws.
 *
 * Kept in a .ts module rather than inside StageBar.tsx for two reasons: it is
 * pure data with no JSX, and Vitest cannot transform .tsx in this project
 * (tsconfig sets `jsx: "preserve"`, which Next requires), so anything that
 * needs a test has to live outside a component file.
 */
export const STAGES: { id: PracticalStep; label: string }[] = [
  { id: "mode", label: "Mode" },
  { id: "details", label: "Details" },
  { id: "generate", label: "Generate" },
  { id: "export", label: "Export" }
];

/**
 * Where each underlying step sits on the four-stage bar.
 *
 * The flow has five steps but the bar draws four: "count" (single vs multiple)
 * is not a stage in the design and collapses into Details. This is a lookup
 * rather than `STAGES.findIndex(s => s.id === current)` because that returns
 * -1 for "count" and would blank the entire bar at exactly the moment the user
 * is choosing single vs bulk.
 */
export const STAGE_INDEX: Record<PracticalStep, number> = {
  mode: 0,
  count: 1, // collapses into Details
  details: 1,
  generate: 2,
  export: 3
};
