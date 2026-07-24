"use client";

import { useCallback, useRef, useState } from "react";
import { recordExportDuration } from "@/lib/client-metrics";
import { getGenerationPreset, projectStages, type GenerationStageView } from "@/lib/generation-stages";

/**
 * The export half of the shared generation-progress surface.
 *
 * Unlike a network generation, a document build is *synchronous* and blocks
 * the main thread (jsPDF/docx run in-page). A timer-driven animation would
 * simply freeze, so this hook does not animate: it advances at the two real
 * boundaries the button can observe — before the build, and once the file has
 * been handed to the browser — with each transition landing on a frame the
 * button already yields for. Every stage shown corresponds to work that has
 * actually started.
 *
 * It also records the wall-clock duration for the developer dashboard's
 * "Average PDF time" tile (see lib/client-metrics.ts).
 */
export function useExportProgress(kind: "pdf" | "docx") {
  const preset = getGenerationPreset("export");
  const [index, setIndex] = useState<number | null>(null);
  const startedAtRef = useRef(0);

  const begin = useCallback(() => {
    startedAtRef.current = Date.now();
    setIndex(0);
  }, []);

  /** Move to a named boundary: "render" once the builder is loaded and about
   *  to run, "download" once the file has been saved. */
  const mark = useCallback((boundary: "render" | "download") => {
    setIndex(boundary === "render" ? 1 : 2);
  }, []);

  const finish = useCallback(
    (ok: boolean) => {
      if (ok && startedAtRef.current) recordExportDuration(kind, Date.now() - startedAtRef.current);
      startedAtRef.current = 0;
      setIndex(null);
    },
    [kind]
  );

  const stages: GenerationStageView[] =
    index === null ? [] : projectStages(preset, index, 1, index >= preset.stages.length - 1);

  return { stages, active: index !== null, begin, mark, finish };
}
