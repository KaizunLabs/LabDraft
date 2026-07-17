"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Cosmetic staged-progress sequence for a single generation request. Stages
 * do not track real backend events — there is no progress channel from the
 * server, and the task explicitly doesn't require one — this is a natural-
 * feeling narrative instead: quick "getting ready" steps, a hold at
 * "Generating Practical" for as long as the real request actually takes,
 * then a brief flourish through the remaining stages once a response has
 * genuinely arrived, before `showStages` flips false and the caller can
 * safely reveal the real result.
 */
export const GENERATION_STAGES = [
  "Preparing Request",
  "Contacting AI",
  "Generating Practical",
  "Formatting Content",
  "Generating PDF",
  "Finalizing"
] as const;

export type GenerationPhase = "idle" | "loading" | "success" | "error";

/** Index of "Generating Practical" — the stage genuinely tied to the network
 *  response, so the sequence holds here until the real fetch resolves. */
const HOLD_AT = 2;
const EARLY_STEP_MS = 650;
const WRAP_STEP_MS = 260;
const SETTLE_HOLD_MS = 350;

export function useGenerationStages(phase: GenerationPhase): {
  stageIndex: number;
  showStages: boolean;
} {
  const [stageIndex, setStageIndex] = useState(0);
  const [showStages, setShowStages] = useState(false);
  const wrapPlayedRef = useRef(false);

  // Reset + start the sequence whenever a fresh loading phase begins; hide
  // immediately on idle/error (no lingering animation on failure — failure
  // gets its own, unambiguous state).
  useEffect(() => {
    if (phase === "loading") {
      setStageIndex(0);
      setShowStages(true);
      wrapPlayedRef.current = false;
    } else if (phase === "idle" || phase === "error") {
      setShowStages(false);
    }
  }, [phase]);

  // Advance through the early stages while genuinely waiting; stop at the
  // hold point regardless of how long the real request takes.
  useEffect(() => {
    if (phase !== "loading") return;
    if (stageIndex >= HOLD_AT) return;
    const t = setTimeout(() => setStageIndex((i) => Math.min(i + 1, HOLD_AT)), EARLY_STEP_MS);
    return () => clearTimeout(t);
  }, [phase, stageIndex]);

  // Wrap-up flourish: plays exactly once per success, then hands control back.
  useEffect(() => {
    if (phase !== "success" || wrapPlayedRef.current) return;
    wrapPlayedRef.current = true;
    let cancelled = false;
    (async () => {
      for (let i = HOLD_AT + 1; i < GENERATION_STAGES.length; i++) {
        await new Promise((r) => setTimeout(r, WRAP_STEP_MS));
        if (cancelled) return;
        setStageIndex(i);
      }
      await new Promise((r) => setTimeout(r, SETTLE_HOLD_MS));
      if (cancelled) return;
      setShowStages(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [phase]);

  return { stageIndex, showStages };
}
