"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { incrementPracticals } from "@/lib/labdraft-stats";
import {
  DEFAULT_TERMINAL_OS,
  OPTIONAL_SECTIONS,
  resolveEffectiveEnvironment,
  type PracticalEnvironment,
  type ProgramInputMode,
  type PracticalLanguage,
  type PracticalResult,
  type PracticalSection,
  type TerminalOs
} from "@/lib/ai-types";
import { loadSectionPrefs, saveSectionPrefs, toRequestSections } from "@/lib/sectionPrefs";
import { CLIENT_FETCH_TIMEOUT_MS, capacityRetryDelayMs, friendlyFetchErrorMessage, readApiResponse } from "@/lib/api-client";
import { validateAim, validateBulkAims, validateBulkForm, validateBulkNumbering, type FieldErrors } from "@/lib/validation";
import { withTimeout } from "@/lib/utils";
import { resolveLanguage } from "@/lib/language";
import { joinStack, type GenerationMode } from "@/lib/technologies";
import { DEFAULT_BULK_MODE, MAX_CHUNK_REASSIGNMENTS, type BulkMode } from "@/lib/bulk-limits";
import { BulkRequestError, isNonRetryableBulkRequestError, runBulkJob, type BulkChunk, type RunAttemptContext } from "@/lib/practicals/bulk-runner";
import { useScreenshotMap } from "@/hooks/useScreenshotMap";
import { useAutoFigures, type PendingFigure } from "@/hooks/useAutoFigures";
import type { ReferenceProfile } from "@/lib/reference-profile";
import { loadTerminalOsPreference } from "@/lib/terminal-os-preference";
import { generationResultFingerprint } from "@/lib/generation-result-context";
import { figureSlotKey, screenshotSlotKey } from "@/lib/screenshots";
import { resolveStepScreenshotSpec, withTerminalOs } from "@/lib/screenshots/spec";
import { summarizeBulkCompletion } from "@/lib/practicals/bulk-completion";
import {
  buildBulkManifest,
  isManualDraftSufficient,
  programmingResultFromManualDraft,
  safeBulkFailureReason,
  type ManualPracticalDraft
} from "@/lib/practicals/bulk-manifest";
import { estimateReservedPages } from "@/lib/practicals/bulk-pagination";
import { suggestedLanguageForSubject } from "@/lib/subjects/language-suggestion";
import type { SubjectOption } from "@/lib/subjects/search";

export type BulkInputMethod = null | "onebyone" | "paste" | "upload";

export type BulkRow = { id: string; practicalNumber: number; aim: string };

export type BulkProgressState = {
  current: number;
  total: number;
  phase: "generating" | "pausing" | "waiting" | "retrying";
} | null;

export type BulkItem = { number: number; aim: string };
export type BulkResultItem = { practicalNumber: number; result: PracticalResult };
export type FailedBulkItem = { number: number; aim: string; error: string };

/** Backoff waits after a 429 before retrying the same practical. Still needed
 *  as a backstop: the runner's pacer keeps the job under the per-minute limit,
 *  but another tab (or a shared IP) can consume the same budget. */
const RATE_LIMIT_BACKOFFS_MS = [10_000, 20_000];
const MAX_CAPACITY_RETRIES = 6;
const MAX_CAPACITY_RECOVERY_MS = 4 * 60_000;

function newId() {
  return typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID()
    : String(Date.now() + Math.random());
}

function sleep(ms: number, signal?: AbortSignal) {
  return new Promise<void>((resolve) => {
    const t = setTimeout(done, ms);
    function done() {
      signal?.removeEventListener("abort", done);
      clearTimeout(t);
      resolve();
    }
    signal?.addEventListener("abort", done);
  });
}

/** Deep-link pre-selection (global search / hero CTA), applied as initial
 *  state only — see useSinglePracticalForm for the same contract. */
export type BulkPracticalInitial = {
  language?: PracticalLanguage;
  subject?: string;
};

export function useBulkPracticalGeneration(bulkMethod: BulkInputMethod, initial?: BulkPracticalInitial) {
  const [bulkSubject, setBulkSubject] = useState(initial?.subject ?? "");
  const [bulkLanguage, setBulkLanguage] = useState<PracticalLanguage>(initial?.language ?? "Python");
  const languageWasManuallyChangedRef = useRef(
    Boolean(initial?.language) && initial?.language !== suggestedLanguageForSubject(initial?.subject ?? "")
  );

  const selectBulkSubject = useCallback((selected: SubjectOption) => {
    setBulkSubject(selected.name);
    const suggestion = suggestedLanguageForSubject(selected.name);
    if (suggestion && !languageWasManuallyChangedRef.current) setBulkLanguage(suggestion);
  }, []);

  const setBulkLanguageManually = useCallback((next: PracticalLanguage) => {
    languageWasManuallyChangedRef.current = true;
    setBulkLanguage(next);
  }, []);
  // Free-text field, only meaningful (and only validated) while bulkLanguage === "Other".
  const [bulkCustomLanguage, setBulkCustomLanguage] = useState("");

  // "single" preserves the pre-existing workflow untouched; "stack" swaps the
  // language select for a 2-4 technology multi-select — same choice as the
  // single-practical form (see useSinglePracticalForm), applied to the whole
  // batch (one stack for every practical, same scope as language/subject).
  const [generationMode, setGenerationMode] = useState<GenerationMode>("single");
  const [stack, setStack] = useState<string[]>([]);

  // Accurate (default) keeps the whole job on one model for a consistent
  // authorial voice; Fast fans it out across every healthy provider and runs
  // several practicals at once. Only meaningful for bulk — a single practical
  // has nothing to fan out — so the toggle is bulk-only and this state never
  // reaches the single-practical form.
  const [bulkMode, setBulkMode] = useState<BulkMode>(DEFAULT_BULK_MODE);
  const [autoRecover, setAutoRecover] = useState(true);
  const [programInputMode, setProgramInputMode] = useState<ProgramInputMode>("auto");

  const [sections, setSectionsState] = useState<PracticalSection[]>([...OPTIONAL_SECTIONS]);

  // Applies to every practical in this batch — same scope as
  // subject/language (tone/detail/style only, see the API route's bounding).
  const [additionalInstructions, setAdditionalInstructions] = useState("");

  const [referenceProfile, setReferenceProfile] = useState<ReferenceProfile | undefined>(undefined);

  // Revealed once the user has tried to submit — same reasoning as the
  // single form: not on every keystroke, only once a submit was attempted.
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const fieldErrors: FieldErrors = useMemo(
    () =>
      validateBulkForm({
        subject: bulkSubject,
        language: bulkLanguage,
        customLanguage: bulkCustomLanguage,
        generationMode,
        stack,
        instructions: additionalInstructions
      }),
    [bulkSubject, bulkLanguage, bulkCustomLanguage, generationMode, stack, additionalInstructions]
  );

  // The single language string every downstream consumer (API requests and
  // combined PDF/DOCX) actually uses — a Technology Stack
  // selection is joined into the same kind of string Code Studio and the
  // single-practical form already send, so nothing past this point needs to
  // know which generation mode produced it.
  const effectiveBulkLanguage = useMemo(
    () => (generationMode === "stack" ? joinStack(stack) : resolveLanguage(bulkLanguage, bulkCustomLanguage)),
    [generationMode, stack, bulkLanguage, bulkCustomLanguage]
  );

  // "auto" (the default) applies to every practical in this batch, same
  // scope as language/subject — see resolveEffectiveEnvironment (ai-types.ts).
  const [bulkEnvironment, setBulkEnvironment] = useState<PracticalEnvironment>("auto");
  // Applies to every practical in this batch, same scope as language/subject.
  const [bulkTerminalOs, setBulkTerminalOsState] = useState<TerminalOs>(DEFAULT_TERMINAL_OS);
  const effectiveBulkEnvironment = useMemo(
    () => resolveEffectiveEnvironment(bulkEnvironment, effectiveBulkLanguage, bulkSubject),
    [bulkEnvironment, effectiveBulkLanguage, bulkSubject]
  );
  // Screenshot slots shared across the whole batch, keyed by
  // lib/screenshots.ts's screenshotSlotKey (`${practicalNumber}:${stepIndex}`)
  // — unambiguous across every practical in the run. Session-only, like the
  // single form's. Auto-rendered
  // tool-skin captures and user uploads share one map (see useScreenshotMap).
  const {
    screenshots,
    includeScreenshots,
    setIncludeScreenshots,
    autoScreenshots,
    setAutoScreenshots,
    attachScreenshot,
    autoAttachScreenshot,
    removeScreenshot,
    refreshAutoScreenshots,
    resetScreenshots
  } = useScreenshotMap();

  /** See the single form's setTerminalOs — changing the style changes how the
   *  figures are drawn, so auto captures are dropped and refilled. */
  const setBulkTerminalOs = useCallback(
    (next: TerminalOs) => {
      setBulkTerminalOsState(next);
      refreshAutoScreenshots();
    },
    [refreshAutoScreenshots]
  );

  useEffect(() => {
    setSectionsState(loadSectionPrefs());
    setBulkTerminalOsState(loadTerminalOsPreference());
  }, []);

  const setSections = useCallback((next: PracticalSection[]) => {
    setSectionsState(next);
    saveSectionPrefs(next);
  }, []);

  // Off by default; applies to every practical in this batch (same "applies
  // to every practical" scope as the language/subject fields), purely a
  // display element, and never persisted — it only affects the current batch.
  const [showExecutionPath, setShowExecutionPath] = useState(false);
  const [executionPath, setExecutionPath] = useState("");

  const [bulkRows, setBulkRows] = useState<BulkRow[]>([
    { id: newId(), practicalNumber: 1, aim: "" }
  ]);
  const [pasteText, setPasteText] = useState("");
  const [filePreview, setFilePreview] = useState<{ number: number; aim: string }[] | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [fileParsing, setFileParsing] = useState(false);
  const [fileConfidence, setFileConfidence] = useState<"high" | "low" | null>(null);
  const [fileReason, setFileReason] = useState<string | null>(null);

  const [bulkGenerating, setBulkGenerating] = useState(false);
  const [bulkProgress, setBulkProgress] = useState<BulkProgressState>(null);
  const [bulkError, setBulkError] = useState<string | null>(null);
  const [bulkResultsState, setBulkResults] = useState<BulkResultItem[] | null>(null);
  const [failedItems, setFailedItems] = useState<FailedBulkItem[]>([]);
  const [requestedItems, setRequestedItems] = useState<BulkItem[]>([]);
  const [manualResults, setManualResults] = useState<BulkResultItem[]>([]);
  const [resultContext, setResultContext] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  /** Monotonic id of the current run. runGeneration bumps it when it starts;
   *  discardActiveRun bumps it when the user abandons the flow. A run whose
   *  captured id no longer matches is an orphan and must stop writing any
   *  state data — including results from requests that were already
   *  in flight when the run was discarded. */
  const runIdRef = useRef(0);
  /** Synchronous re-entrancy guard for handleGenerateAll/retryFailed.
   *  `bulkGenerating` state alone can't close the window between a click and
   *  React's next commit (same reason DownloadPdfButton uses an inFlightRef). */
  const inFlightRef = useRef(false);

  const bulkPracticalsList = useMemo(() => {
    if (bulkMethod === "onebyone") {
      return bulkRows
        .map((r) => ({
          number: r.practicalNumber,
          aim: r.aim.trim()
        }))
        .filter((r) => r.aim.length > 0)
        .sort((a, b) => a.number - b.number);
    }
    if (bulkMethod === "upload" && filePreview?.length) {
      return filePreview.map((p) => ({ number: p.number, aim: p.aim.trim() })).filter((p) => p.aim);
    }
    return [];
  }, [bulkMethod, bulkRows, filePreview]);

  const currentResultContext = useMemo(
    () =>
      generationResultFingerprint({
        method: bulkMethod,
        subject: bulkSubject.trim(),
        language: effectiveBulkLanguage,
        generationMode,
        stack,
        bulkMode,
        programInputMode,
        environment: bulkEnvironment,
        terminalOs: bulkTerminalOs,
        sections,
        instructions: additionalInstructions.trim(),
        referenceProfile: referenceProfile ?? null,
        rows: bulkRows.map((row) => ({ number: row.practicalNumber, aim: row.aim.trim() })),
        pasteText: pasteText.trim(),
        filePreview: filePreview?.map((row) => ({ number: row.number, aim: row.aim.trim() })) ?? null
      }),
    [
      additionalInstructions,
      bulkEnvironment,
      bulkMethod,
      bulkMode,
      programInputMode,
      bulkRows,
      bulkSubject,
      bulkTerminalOs,
      effectiveBulkLanguage,
      filePreview,
      generationMode,
      pasteText,
      referenceProfile,
      sections,
      stack
    ]
  );
  const outputMatchesCurrentInputs = resultContext === currentResultContext;
  const bulkResults = outputMatchesCurrentInputs ? bulkResultsState : null;
  const visibleFailedItems = outputMatchesCurrentInputs ? failedItems : [];
  const visibleRequestedItems = outputMatchesCurrentInputs ? requestedItems : [];
  const visibleManualResults = outputMatchesCurrentInputs ? manualResults : [];
  const bulkCompletion = useMemo(
    () =>
      summarizeBulkCompletion(
        visibleRequestedItems,
        bulkResults ?? [],
        visibleFailedItems,
        visibleManualResults
      ),
    [bulkResults, visibleFailedItems, visibleManualResults, visibleRequestedItems]
  );
  const batchManifest = useMemo(
    () =>
      buildBulkManifest<PracticalResult>({
        requested: visibleRequestedItems,
        generated: bulkResults ?? [],
        failed: visibleFailedItems,
        manual: visibleManualResults,
        reservation: {
          sections: toRequestSections(sections),
          environment: effectiveBulkEnvironment,
          hasFigures:
            includeScreenshots &&
            (bulkResults ?? []).some((item) => (item.result.figures?.length ?? 0) > 0)
        },
        estimateReservedPages
      }),
    [
      bulkResults,
      effectiveBulkEnvironment,
      includeScreenshots,
      sections,
      visibleFailedItems,
      visibleManualResults,
      visibleRequestedItems
    ]
  );

  const fetchOnePractical = useCallback(
    async (
      p: BulkItem,
      signal: AbortSignal,
      /** Position within this job, plus the job's Accurate/Fast intent and
       *  which reassignment round this is. Sent so the server can spread a
       *  large manual across providers' separate quotas instead of draining
       *  one, and so a practical that already failed starts somewhere else.
       *  Purely advisory — none of it can widen any server-side limit. */
      bulk?: { index: number; total: number; mode: BulkMode; attempt: number },
      onWait?: (waiting: boolean) => void
    ): Promise<BulkResultItem> => {
      const startedAt = Date.now();
      let rateLimitRetries = 0;
      let capacityRetries = 0;
      const wait = async (ms: number) => {
        onWait?.(true);
        try {
          await sleep(ms, signal);
          if (signal.aborted) throw new DOMException("Aborted", "AbortError");
        } finally {
          onWait?.(false);
        }
      };

      for (;;) {
        const res = await fetch("/api/generate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            subject: bulkSubject.trim(),
            practicalNumber: p.number,
            aim: p.aim.trim(),
            language: effectiveBulkLanguage,
            sections: toRequestSections(sections),
            programInputMode,
            environment: bulkEnvironment,
            terminalOs: bulkTerminalOs,
            ...(referenceProfile ? { referenceProfile } : {}),
            ...(bulk
              ? {
                  bulkIndex: bulk.index,
                  bulkTotal: bulk.total,
                  bulkMode: bulk.mode,
                  bulkAttempt: bulk.attempt
                }
              : {}),
            ...(additionalInstructions.trim() ? { additionalInstructions: additionalInstructions.trim() } : {})
          }),
          // Combined with a per-attempt timeout: aborts on either the run's
          // own cancel/discard signal or a hung response, whichever is first.
          signal: withTimeout(signal, CLIENT_FETCH_TIMEOUT_MS)
        });
        if (autoRecover && res.status === 429 && rateLimitRetries < RATE_LIMIT_BACKOFFS_MS.length) {
          await wait(RATE_LIMIT_BACKOFFS_MS[rateLimitRetries++]);
          continue;
        }
        const capacityDelay = autoRecover ? capacityRetryDelayMs(res) : null;
        if (
          capacityDelay !== null &&
          capacityRetries < MAX_CAPACITY_RETRIES &&
          Date.now() - startedAt + capacityDelay < MAX_CAPACITY_RECOVERY_MS
        ) {
          capacityRetries++;
          await wait(capacityDelay);
          continue;
        }
        const result = await readApiResponse<PracticalResult>(res);
        if (!result.ok) throw new BulkRequestError(result.error, result.status);
        return { practicalNumber: p.number, result: result.data };
      }
    },
    [additionalInstructions, autoRecover, bulkEnvironment, bulkSubject, bulkTerminalOs, effectiveBulkLanguage, programInputMode, referenceProfile, sections]
  );

  const commitResults = useCallback(
    (results: BulkResultItem[], context: string) => {
      const sorted = [...results].sort((a, b) => a.practicalNumber - b.practicalNumber);
      setBulkResults(sorted.length > 0 ? sorted : null);
      setResultContext(context);
    },
    []
  );

  /** Generates every item in `list`, merging into `existing`. Each success is
   *  committed to this session immediately, so a later failure or cancel
   *  cannot cost already-finished practicals. */
  const runGeneration = useCallback(
    async (
      list: BulkItem[],
      existing: BulkResultItem[],
      context: string,
      preservedFailures: FailedBulkItem[] = []
    ) => {
      const runId = ++runIdRef.current;
      // True once the user has abandoned this run (method switch / start
      // over). Distinct from plain Cancel: a cancelled run still reports its
      // partial outcome below; a stale run must go silent entirely, because
      // the state it would write belongs to a context that no longer exists.
      const isStale = () => runIdRef.current !== runId;
      const controller = new AbortController();
      abortRef.current = controller;
      setBulkGenerating(true);
      setBulkProgress({ current: 1, total: list.length, phase: "generating" });
      setBulkError(null);
      setResultContext(context);

      const jobStartedAt = performance.now();
      // Chunks carry their ORIGINAL position, which is the only thing the
      // recombine keys off. Under Fast-mode concurrency the workers finish in
      // whatever order the providers respond, so ordering can no longer be a
      // side effect of the loop the way it was when this ran sequentially.
      const chunks: BulkChunk<BulkItem>[] = list.map((item, index) => ({ index, item }));
      let waitingRequests = 0;

      const summary = await runBulkJob<BulkItem, BulkResultItem>({
        chunks,
        mode: bulkMode,
        maxReassignments: autoRecover ? MAX_CHUNK_REASSIGNMENTS : 0,
        signal: controller.signal,
        // Cancellation and malformed client requests cannot improve through
        // reassignment. A per-request timeout can, and leaves this controller
        // unaborted, so it remains retryable.
        isFatal: (e) =>
          (e instanceof DOMException && e.name === "AbortError" && controller.signal.aborted) ||
          isNonRetryableBulkRequestError(e),
        runOne: (item, context: RunAttemptContext) =>
          fetchOnePractical(
            item,
            controller.signal,
            {
              index: context.index,
              total: context.total,
              mode: context.mode,
              attempt: context.attempt
            },
            (waiting) => {
              if (isStale()) return;
              waitingRequests += waiting ? 1 : -1;
              setBulkProgress((prev) => prev ? { ...prev, phase: waitingRequests > 0 ? "waiting" : "generating" } : prev);
            }
          ),
        onResult: (ordered) => {
          if (isStale()) return;
          // Commit on every success. `ordered` is already sorted by original
          // index, so parallel providers cannot scramble the manual.
          commitResults([...existing, ...ordered.map((r) => r.value)], context);
        },
        onSettled: (outcome, completed, total) => {
          if (isStale()) return;
          if (outcome.ok) incrementPracticals(1);
          setBulkProgress({
            current: Math.min(completed + 1, total),
            total,
            phase: waitingRequests > 0 ? "waiting" : "generating"
          });
        },
        // The pacer replaced the old fixed inter-request sleep, so it is now
        // the thing that makes a job visibly wait. Keep reporting that as the
        // existing "pausing" phase rather than letting the bar sit still.
        onPacing: (waiting) => {
          if (isStale()) return;
          setBulkProgress((prev) =>
            prev ? { ...prev, phase: waitingRequests > 0 ? "waiting" : waiting ? "pausing" : "generating" } : prev
          );
        }
      });

      if (isStale()) return;

      const results: BulkResultItem[] = [...existing, ...summary.results.map((r) => r.value)];
      const cancelled = summary.cancelled;
      const failed: FailedBulkItem[] = summary.failures.map(({ index, error }) => ({
        ...list[index],
        error: safeBulkFailureReason(error)
      }));

      // One-line summary per bulk job. Deliberately carries NO provider names:
      // which model served each practical is server-side information (see the
      // gateway's per-request `[LabDraft AI]` lines, which do record it), and
      // the client must not learn or leak it.
      console.info(
        `[LabDraft AI] bulk job mode=${bulkMode} total=${list.length} ` +
          `succeeded=${results.length - existing.length} failed=${failed.length} ` +
          `elapsed=${Math.round(performance.now() - jobStartedAt)}ms` +
          (cancelled ? " cancelled=true" : "")
      );

      setFailedItems([...preservedFailures, ...failed].sort((a, b) => a.number - b.number));
      if (cancelled) {
        setBulkError(
          results.length > 0
            ? `Cancelled. ${results.length} practical${results.length !== 1 ? "s" : ""} finished before cancelling — you can still download them or retry the rest.`
            : "Cancelled."
        );
      } else if (failed.length > 0) {
        const errorSummary = failed
          .slice(0, 3)
          .map((f) => `Practical #${f.number}: ${f.error}`)
          .join(" • ");
        const moreCount = failed.length > 3 ? ` (+ ${failed.length - 3} more)` : "";
        setBulkError(
          `${failed.length} practical${failed.length !== 1 ? "s" : ""} failed${moreCount}.\n${errorSummary}${moreCount}. ${results.length > 0 ? "You can retry the failed ones below." : "Please retry."}`
        );
      }

      abortRef.current = null;
      setBulkGenerating(false);
      setBulkProgress(null);
    },
    [autoRecover, bulkMode, commitResults, fetchOnePractical]
  );

  async function handleGenerateAll() {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    try {
      setBulkError(null);

      // Validate (and, for paste, parse) before touching existing results.
      const formErrors = validateBulkForm({
        subject: bulkSubject,
        language: bulkLanguage,
        customLanguage: bulkCustomLanguage,
        generationMode,
        stack,
        instructions: additionalInstructions
      });
      if (Object.keys(formErrors).length > 0) {
        setSubmitAttempted(true);
        setBulkError(
          formErrors.subject ?? formErrors.language ?? formErrors.customLanguage ?? formErrors.stack ?? formErrors.instructions
        );
        return;
      }

      let list: BulkItem[] = [];

      if (bulkMethod === "onebyone" || bulkMethod === "upload") {
        list = bulkPracticalsList;
      } else if (bulkMethod === "paste") {
        if (!pasteText.trim()) {
          setBulkError("Paste your practical aims first.");
          return;
        }
        try {
          setBulkGenerating(true);
          setBulkProgress({ current: 1, total: 1, phase: "generating" });

          const res = await fetch("/api/parse-practicals", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ text: pasteText }),
            signal: AbortSignal.timeout(CLIENT_FETCH_TIMEOUT_MS)
          });
          const result = await readApiResponse<{
            practicals?: { number: number; aim: string }[];
            confidence?: "high" | "low";
            reason?: string;
          }>(res, "Could not parse pasted text.");
          if (!result.ok) throw new Error(result.error);
          const data = result.data;

          const parsedList = (data.practicals ?? []).map((p) => ({
            number: p.number,
            aim: p.aim.trim()
          }));
          if (parsedList.length === 0) throw new Error("No practicals found in pasted text.");

          if (data.confidence === "low") {
            setBulkRows(
              parsedList.map((p) => ({
                id: newId(),
                practicalNumber: p.number,
                aim: p.aim
              }))
            );
            setBulkError(`⚠️ Low parsing confidence: "${data.reason || "unstructured text"}". We loaded the parsed aims below. Please review and edit them before generating.`);
            setBulkGenerating(false);
            setBulkProgress(null);
            return;
          }

          list = parsedList;
        } catch (e) {
          setBulkError(friendlyFetchErrorMessage(e, "Parse failed."));
          setBulkGenerating(false);
          setBulkProgress(null);
          return;
        }
      }

      if (list.length === 0) {
        setBulkGenerating(false);
        setBulkProgress(null);
        setBulkError("Add at least one practical with an aim.");
        return;
      }

      // The one choke point every input method converges on — typed rows,
      // pasted text and an uploaded document's parsed numbers all land here.
      // Checked before the destructive reset below, so a numbering mistake
      // never costs the user their previous in-session batch.
      const numberingError = validateBulkNumbering(list);
      if (numberingError) {
        setBulkGenerating(false);
        setBulkProgress(null);
        setBulkError(numberingError);
        return;
      }

      const aimError = validateBulkAims(list);
      if (aimError) {
        setBulkGenerating(false);
        setBulkProgress(null);
        setBulkError(aimError);
        return;
      }

      list.sort((a, b) => a.number - b.number);

      // Every input is valid and a run is definitely starting — only now is
      // it safe to discard the previous in-session batch.
      const context = currentResultContext;
      setBulkResults(null);
      setResultContext(context);
      setFailedItems([]);
      setRequestedItems([...list]);
      setManualResults([]);
      resetScreenshots();

      await runGeneration(list, [], context);
    } finally {
      inFlightRef.current = false;
    }
  }

  async function retryFailed() {
    if (
      inFlightRef.current ||
      failedItems.length === 0 ||
      bulkGenerating ||
      resultContext !== currentResultContext
    ) return;
    inFlightRef.current = true;
    try {
      const list = [...failedItems].sort((a, b) => a.number - b.number);
      const aimError = validateBulkAims(list);
      if (aimError) {
        setBulkError(aimError);
        return;
      }
      setFailedItems([]);
      // Merging into the existing results: retried successes are committed
      // incrementally alongside them, and retried failures leave them intact.
      await runGeneration(list, bulkResults ?? [], currentResultContext);
    } finally {
      inFlightRef.current = false;
    }
  }

  /** User pressed Cancel: stop the run but let it report its partial outcome
   *  ("Cancelled. N finished…") — the user is still looking at this context. */
  function cancelBulk() {
    abortRef.current?.abort();
  }

  /** User abandoned the flow (method switch / start over / editing parsed
   *  aims): silence any in-flight run completely. Bumping the run id makes the
   *  orphan stale — it stops before its next state write — and the
   *  abort stops its current request/pause so no further AI calls are issued.
   *  The generating UI state is reset here because the silenced run no longer
   *  will. */
  function discardActiveRun() {
    runIdRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    setBulkGenerating(false);
    setBulkProgress(null);
  }

  function addBulkRow() {
    const nextNum =
      bulkRows.length === 0 ? 1 : Math.max(...bulkRows.map((r) => r.practicalNumber)) + 1;
    setBulkRows((prev) => [...prev, { id: newId(), practicalNumber: nextNum, aim: "" }]);
  }

  function removeBulkRow(id: string) {
    setBulkRows((prev) => (prev.length <= 1 ? prev : prev.filter((r) => r.id !== id)));
  }

  function updateBulkRow(id: string, patch: Partial<Pick<BulkRow, "practicalNumber" | "aim">>) {
    setBulkRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  }

  async function onFileChange(file: File | null) {
    setFilePreview(null);
    setFileName(null);
    setFileConfidence(null);
    setFileReason(null);
    setBulkError(null);
    if (!file) return;

    const allowedExts = [".pdf", ".docx", ".doc", ".pptx", ".ppt", ".csv", ".xlsx", ".txt", ".rtf", ".md", ".markdown", ".odt"];
    const fileExt = "." + file.name.split(".").pop()?.toLowerCase();
    if (!allowedExts.includes(fileExt)) {
      setBulkError("Unsupported file type. Please upload a valid document.");
      return;
    }

    // Mirrors MAX_UPLOAD_BYTES in lib/file-extractor.ts (kept as a literal:
    // importing that module would pull mammoth/exceljs/adm-zip into the
    // client bundle). The server re-checks regardless.
    if (file.size > 4 * 1024 * 1024) {
      setBulkError("File is too large (max 4 MB).");
      return;
    }

    setFileName(file.name);
    setFileParsing(true);

    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch("/api/parse-file", {
        method: "POST",
        body: formData,
        signal: AbortSignal.timeout(CLIENT_FETCH_TIMEOUT_MS)
      });

      const result = await readApiResponse<{
        practicals?: { number: number; aim: string }[];
        confidence?: "high" | "low";
        reason?: string;
      }>(res, "Failed to parse file.");
      if (!result.ok) throw new Error(result.error);
      const data = result.data;

      const parsedList = (data.practicals ?? []).map((p) => ({
        number: p.number,
        aim: p.aim.trim()
      }));

      setFilePreview(parsedList);
      setFileConfidence(data.confidence ?? null);
      setFileReason(data.reason ?? null);

      if (data.confidence === "low") {
        setBulkRows(
          parsedList.map((p) => ({
            id: newId(),
            practicalNumber: p.number,
            aim: p.aim
          }))
        );
        setBulkError(`⚠️ Low parsing confidence in "${file.name}": "${data.reason || "unstructured format"}". We loaded the aims below. Please review and edit them.`);
      }
    } catch (e) {
      setBulkError(friendlyFetchErrorMessage(e, "File parsing failed."));
    } finally {
      setFileParsing(false);
    }
  }

  function resetMethodSwitch() {
    // Silence the run before clearing so an orphan cannot repopulate output.
    discardActiveRun();
    setBulkResults(null);
    setResultContext(null);
    setBulkError(null);
    setFilePreview(null);
    setFileName(null);
    setPasteText("");
    setFailedItems([]);
    setRequestedItems([]);
    setManualResults([]);
    resetScreenshots();
  }

  async function retryOne(practicalNumber: number) {
    if (inFlightRef.current || bulkGenerating || resultContext !== currentResultContext) return;
    const target = failedItems.find((item) => item.number === practicalNumber);
    if (!target) return;
    const aimError = validateAim(target.aim);
    if (aimError) {
      setBulkError(`Practical #${target.number}: ${aimError}`);
      return;
    }
    inFlightRef.current = true;
    try {
      const preserved = failedItems.filter((item) => item.number !== practicalNumber);
      setFailedItems(preserved);
      await runGeneration([target], bulkResults ?? [], currentResultContext, preserved);
    } finally {
      inFlightRef.current = false;
    }
  }

  function completeManually(practicalNumber: number, draft: ManualPracticalDraft): boolean {
    const requested = requestedItems.find((item) => item.number === practicalNumber);
    if (!requested || !isManualDraftSufficient(draft, ["aim", ...sections])) return false;
    const result = programmingResultFromManualDraft(requested.aim, draft, sections);
    setBulkResults((current) =>
      current?.filter((item) => item.practicalNumber !== practicalNumber) ?? null
    );
    setManualResults((current) =>
      [
        ...current.filter((item) => item.practicalNumber !== practicalNumber),
        { practicalNumber, result }
      ].sort((a, b) => a.practicalNumber - b.practicalNumber)
    );
    setFailedItems((current) => current.filter((item) => item.number !== practicalNumber));
    return true;
  }

  function resetOutput() {
    discardActiveRun();
    setBulkResults(null);
    setResultContext(null);
    setBulkError(null);
    setFailedItems([]);
    setRequestedItems([]);
    setManualResults([]);
    resetScreenshots();
  }

  const pendingFigures = useMemo<PendingFigure[]>(() => {
    const terminalEnvironment =
      effectiveBulkEnvironment === "ide" ? "terminal" : effectiveBulkEnvironment;

    return (bulkResults ?? []).flatMap((item) => {
      const figures: PendingFigure[] = (item.result.figures ?? []).map((figure, index) => ({
        slotKey: figureSlotKey(item.practicalNumber, index),
        spec: withTerminalOs(figure.spec, bulkTerminalOs)
      }));
      const steps: PendingFigure[] = (item.result.steps ?? []).flatMap((step, index) => {
        const spec = resolveStepScreenshotSpec(step, terminalEnvironment, bulkTerminalOs);
        return spec
          ? [{ slotKey: screenshotSlotKey(item.practicalNumber, index), spec }]
          : [];
      });
      return [...figures, ...steps];
    });
  }, [bulkResults, bulkTerminalOs, effectiveBulkEnvironment]);
  const figureRenderState = useAutoFigures(
    pendingFigures,
    includeScreenshots && autoScreenshots,
    screenshots,
    autoAttachScreenshot
  );

  function resetAll() {
    discardActiveRun();
    setBulkSubject("");
    setBulkLanguage("Python");
    languageWasManuallyChangedRef.current = false;
    setBulkCustomLanguage("");
    setGenerationMode("single");
    setStack([]);
    setBulkMode(DEFAULT_BULK_MODE);
    setAutoRecover(true);
    setProgramInputMode("auto");
    setBulkEnvironment("auto");
    setBulkTerminalOsState(loadTerminalOsPreference());
    setShowExecutionPath(false);
    setExecutionPath("");
    setAdditionalInstructions("");
    setSubmitAttempted(false);
    setBulkRows([{ id: newId(), practicalNumber: 1, aim: "" }]);
    setPasteText("");
    setFilePreview(null);
    setFileName(null);
    setBulkResults(null);
    setResultContext(null);
    setBulkError(null);
    setBulkGenerating(false);
    setBulkProgress(null);
    setFailedItems([]);
    setRequestedItems([]);
    setManualResults([]);
    resetScreenshots();
  }

  function editParsedAimsInOneByOne() {
    if (!filePreview) return;
    // Also an "abandon the current flow" action — if a run is generating from
    // this upload's aims, editing them makes that run meaningless. No-op when
    // nothing is running.
    discardActiveRun();
    setBulkRows(
      filePreview.map((p) => ({
        id: newId(),
        practicalNumber: p.number,
        aim: p.aim
      }))
    );
  }

  return {
    bulkSubject,
    setBulkSubject,
    selectBulkSubject,
    bulkLanguage,
    setBulkLanguage: setBulkLanguageManually,
    bulkCustomLanguage,
    setBulkCustomLanguage,
    generationMode,
    setGenerationMode,
    stack,
    setStack,
    bulkMode,
    setBulkMode,
    autoRecover,
    setAutoRecover,
    programInputMode,
    setProgramInputMode,
    effectiveBulkLanguage,
    bulkEnvironment,
    setBulkEnvironment,
    bulkTerminalOs,
    setBulkTerminalOs,
    effectiveBulkEnvironment,
    screenshots,
    includeScreenshots,
    setIncludeScreenshots,
    autoScreenshots,
    setAutoScreenshots,
    figureRenderState,
    attachScreenshot,
    autoAttachScreenshot,
    removeScreenshot,
    sections,
    setSections,
    showExecutionPath,
    setShowExecutionPath,
    executionPath,
    setExecutionPath,
    additionalInstructions,
    setAdditionalInstructions,
    referenceProfile,
    setReferenceProfile,
    fieldErrors,
    submitAttempted,
    bulkRows,
    pasteText,
    setPasteText,
    filePreview,
    fileName,
    fileParsing,
    fileConfidence,
    fileReason,
    bulkGenerating,
    bulkProgress,
    bulkError,
    bulkResults,
    manualResults: visibleManualResults,
    batchManifest,
    failedItems: visibleFailedItems,
    bulkCompletion,
    bulkPracticalsList,
    handleGenerateAll,
    retryFailed,
    retryOne,
    completeManually,
    cancelBulk,
    addBulkRow,
    removeBulkRow,
    updateBulkRow,
    onFileChange,
    resetMethodSwitch,
    resetOutput,
    resetAll,
    editParsedAimsInOneByOne
  };
}

export type BulkPracticalGenerationState = ReturnType<typeof useBulkPracticalGeneration>;
