/**
 * Stage vocabulary for the shared Generation Progress component.
 *
 * One list per kind of work, so every generator in the app narrates its own
 * work honestly ("Generating Algorithm" only appears where an algorithm is
 * actually produced) while sharing a single component, a single set of
 * timings and a single visual language.
 *
 * `holdAt` is the one stage genuinely tied to the network round trip. There
 * is no progress channel from the server — routes return once, at the end —
 * so the sequence advances through the cheap early stages on a timer, then
 * *waits* at `holdAt` for as long as the real request takes, and only walks
 * the remaining stages once a response has genuinely arrived. Nothing here
 * claims progress the app cannot observe.
 */

export type GenerationStage = {
  id: string;
  label: string;
};

export type GenerationPreset = {
  id: string;
  stages: readonly GenerationStage[];
  /** Index of the stage that waits for the real response. */
  holdAt: number;
};

const stage = (id: string, label: string): GenerationStage => ({ id, label });

export const GENERATION_PRESETS = {
  "programming-lab": {
    id: "programming-lab",
    stages: [
      stage("theory", "Generating Theory"),
      stage("algorithm", "Generating Algorithm"),
      stage("code", "Generating Code"),
      stage("screenshots", "Generating Screenshots"),
      stage("observations", "Generating Observations"),
      stage("building", "Building Practical")
    ],
    holdAt: 2
  },
  "general-practical": {
    id: "general-practical",
    stages: [
      stage("theory", "Generating Theory"),
      stage("procedure", "Generating Procedure"),
      stage("observations", "Generating Observations"),
      stage("figures", "Generating Figures"),
      stage("building", "Building Practical")
    ],
    holdAt: 1
  },
  "code-studio-generate": {
    id: "code-studio-generate",
    stages: [
      stage("prepare", "Preparing Request"),
      stage("code", "Generating Code"),
      stage("output", "Generating Output"),
      stage("ready", "Preparing Result")
    ],
    holdAt: 1
  },
  "code-studio-simulate": {
    id: "code-studio-simulate",
    stages: [
      stage("prepare", "Preparing Request"),
      stage("run", "Simulating Output"),
      stage("ready", "Preparing Result")
    ],
    holdAt: 1
  },
  export: {
    id: "export",
    stages: [
      stage("building", "Building Practical"),
      stage("pdf", "Rendering PDF"),
      stage("download", "Preparing Download")
    ],
    holdAt: 1
  }
} as const satisfies Record<string, GenerationPreset>;

export type GenerationPresetId = keyof typeof GENERATION_PRESETS;

export function getGenerationPreset(id: GenerationPresetId): GenerationPreset {
  return GENERATION_PRESETS[id];
}

/** Per-stage view state consumed by the component. `progress` is 0..1 within
 *  the stage itself, so each stage draws its own bar. */
export type GenerationStageView = {
  id: string;
  label: string;
  state: "pending" | "active" | "done";
  progress: number;
};

/** Pure projection of (preset, index, progress) onto what to draw — the
 *  timing logic lives in the hook, the arithmetic is tested here. */
export function projectStages(
  preset: GenerationPreset,
  activeIndex: number,
  activeProgress: number,
  complete: boolean
): GenerationStageView[] {
  return preset.stages.map((s, i) => {
    if (complete || i < activeIndex) return { ...s, state: "done" as const, progress: 1 };
    if (i === activeIndex) {
      return { ...s, state: "active" as const, progress: Math.min(1, Math.max(0, activeProgress)) };
    }
    return { ...s, state: "pending" as const, progress: 0 };
  });
}

/** Timing constants, shared so the hook and its tests agree. */
export const STAGE_TIMING = {
  /** Timer tick. */
  tickMs: 90,
  /** Fraction of a stage completed per tick while advancing normally. */
  stepPerTick: 0.055,
  /** The waiting stage creeps toward — but never reaches — this, so the bar
   *  never sits at 100% while the request is still in flight. */
  holdCeiling: 0.92,
  /** Fraction added per tick once the response has arrived. */
  wrapStepPerTick: 0.34,
  /** How long the completed list stays up before the caller reveals the
   *  real result. */
  settleMs: 320
} as const;
