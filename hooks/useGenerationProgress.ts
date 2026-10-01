"use client";

import { useEffect, useRef, useState } from "react";
import {
  getGenerationPreset,
  projectStages,
  STAGE_TIMING,
  type GenerationPresetId,
  type GenerationStageView
} from "@/lib/generation-stages";

/**
 * Drives the shared Generation Progress component for one request.
 *
 * Replaces the older per-form `useGenerationStages`: same honesty contract
 * (advance through the cheap stages, wait at the network-bound one, walk the
 * rest only once a response has genuinely arrived), now parameterised by
 * preset so Programming Lab, General Practical, Code Studio and the export
 * buttons all share one implementation.
 *
 * All three moving parts live in ONE state object updated by ONE pure
 * updater. React may invoke an updater twice under StrictMode, so anything
 * that advanced a second piece of state from inside another's updater would
 * double-step in development — hence a single reducer-shaped transition.
 *
 * `showStages` staying true briefly after success is deliberate: it lets the
 * caller keep the panel mounted through the completion pass and swap in the
 * real result once every bar has actually filled.
 */
export type GenerationPhase = "idle" | "loading" | "success" | "error";

type Progress = { index: number; progress: number; complete: boolean };

const START: Progress = { index: 0, progress: 0, complete: false };

export function useGenerationProgress(
  phase: GenerationPhase,
  presetId: GenerationPresetId
): { stages: GenerationStageView[]; showStages: boolean; activeIndex: number; elapsedSeconds: number } {
  const preset = getGenerationPreset(presetId);
  const lastIndex = preset.stages.length - 1;
  const [state, setState] = useState<Progress>(START);
  const [showStages, setShowStages] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const wrapPlayedRef = useRef(false);

  useEffect(() => {
    if (phase === "loading") {
      setState(START);
      setShowStages(true);
      setElapsedSeconds(0);
      wrapPlayedRef.current = false;
    } else if (phase === "idle" || phase === "error") {
      // Failure gets its own unambiguous state (GenerationErrorPanel) — no
      // lingering progress animation underneath it.
      setShowStages(false);
    }
  }, [phase]);

  useEffect(() => {
    if (phase !== "loading") return;
    const startedAt = Date.now();
    const timer = setInterval(
      () => setElapsedSeconds(Math.floor((Date.now() - startedAt) / 1000)),
      1000
    );
    return () => clearInterval(timer);
  }, [phase]);

  // Waiting: step through the cheap stages, then creep toward — never
  // reaching — the hold ceiling for as long as the real request takes.
  useEffect(() => {
    if (phase !== "loading") return;
    const timer = setInterval(() => {
      setState((current) => {
        if (current.index >= preset.holdAt) {
          return {
            ...current,
            progress: Math.min(
              STAGE_TIMING.holdCeiling,
              current.progress + STAGE_TIMING.stepPerTick * 0.35
            )
          };
        }
        const next = current.progress + STAGE_TIMING.stepPerTick;
        return next >= 1
          ? { ...current, index: Math.min(current.index + 1, preset.holdAt), progress: 0 }
          : { ...current, progress: next };
      });
    }, STAGE_TIMING.tickMs);
    return () => clearInterval(timer);
  }, [phase, preset.holdAt]);

  // Completion pass: fill the waiting stage, then walk the remaining ones.
  useEffect(() => {
    if (phase !== "success" || wrapPlayedRef.current) return;
    wrapPlayedRef.current = true;

    const timer = setInterval(() => {
      setState((current) => {
        if (current.complete) return current;
        const next = current.progress + STAGE_TIMING.wrapStepPerTick;
        if (next < 1) return { ...current, progress: next };
        if (current.index >= lastIndex) return { index: lastIndex, progress: 1, complete: true };
        return { ...current, index: current.index + 1, progress: 0 };
      });
    }, STAGE_TIMING.tickMs);

    return () => clearInterval(timer);
  }, [phase, lastIndex]);

  // Hide shortly after every bar has filled — separate from the pass above so
  // the timeout is owned by the state it reacts to, not by an interval.
  useEffect(() => {
    if (!state.complete) return;
    const timer = setTimeout(() => setShowStages(false), STAGE_TIMING.settleMs);
    return () => clearTimeout(timer);
  }, [state.complete]);

  return {
    stages: projectStages(preset, state.index, state.progress, state.complete),
    showStages,
    activeIndex: state.index,
    elapsedSeconds
  };
}
