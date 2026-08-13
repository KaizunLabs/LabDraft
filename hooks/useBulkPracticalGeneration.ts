"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { incrementPracticals } from "@/lib/labdraft-stats";
import {
  DEFAULT_TERMINAL_OS,
  OPTIONAL_SECTIONS,
  resolveEffectiveEnvironment,
  type PracticalEnvironment,
  type PracticalLanguage,
  type PracticalResult,
  type PracticalSection,
  type TerminalOs
} from "@/lib/ai-types";
import { loadSectionPrefs, saveSectionPrefs, toRequestSections } from "@/lib/sectionPrefs";
import { CLIENT_FETCH_TIMEOUT_MS, friendlyFetchErrorMessage, readApiResponse } from "@/lib/api-client";
import { validateBulkForm, validateBulkNumbering, type FieldErrors } from "@/lib/validation";
import { withTimeout } from "@/lib/utils";
import { deriveLanguageSelection, resolveLanguage } from "@/lib/language";
import { joinStack, STACK_SEPARATOR, type GenerationMode } from "@/lib/technologies";
import { DEFAULT_BULK_MODE, type BulkMode } from "@/lib/bulk-limits";
import { runBulkJob, type BulkChunk, type RunAttemptContext } from "@/lib/practicals/bulk-runner";
import { useScreenshotMap } from "@/hooks/useScreenshotMap";
import type { ReferenceProfile } from "@/lib/reference-profile";

export type BulkInputMethod = null | "onebyone" | "paste" | "upload";

export type BulkRow = { id: string; practicalNumber: number; aim: string };

export type BulkProgressState = {
  current: number;
  total: number;
  phase: "generating" | "pausing" | "retrying";
} | null;

export type BulkItem = { number: number; aim: string };
export type BulkResultItem = { practicalNumber: number; result: PracticalResult };
export type FailedBulkItem = { number: number; aim: string; error: string };

const DRAFT_KEY = "labdraft_bulk_results_draft";
/** Backoff waits after a 429 before retrying the same practical. Still needed
 *  as a backstop: the runner's pacer keeps the job under the per-minute limit,
 *  but another tab (or a shared IP) can consume the same budget. */
const RATE_LIMIT_BACKOFFS_MS = [10_000, 20_000];

type Draft = {
  subject: string;
  // Always the resolved language name (never the raw "Other" select value)
  // so a restored draft doesn't depend on the free-text field's contents —
  // deriveLanguageSelection below rebuilds the select + custom-text state
  // from this string.
  language: string;
  results: BulkResultItem[];
  savedAt: number;
};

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

function loadDraft(): Draft | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const draft = JSON.parse(raw) as Draft;
    if (!Array.isArray(draft.results) || draft.results.length === 0) return null;
    return draft;
  } catch {
    return null;
  }
}

function saveDraft(draft: Draft) {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // Storage full/unavailable — persistence is best-effort.
  }
}

function clearDraft() {
  try {
    localStorage.removeItem(DRAFT_KEY);
  } catch {
    // ignore
  }
}

/** Deep-link pre-selection (global search / hero CTA), applied as initial
 *  state only — see useSinglePracticalForm for the same contract. */
export type BulkPracticalInitial = {
  language?: PracticalLanguage;
};

export function useBulkPracticalGeneration(bulkMethod: BulkInputMethod, initial?: BulkPracticalInitial) {
  const [bulkSubject, setBulkSubject] = useState("");
  const [bulkLanguage, setBulkLanguage] = useState<PracticalLanguage>(initial?.language ?? "Python");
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

  // The single language string every downstream consumer (API requests,
  // combined PDF/DOCX, saved draft) actually uses — a Technology Stack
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
  // single form's — never written into the localStorage draft. Auto-rendered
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
  const [bulkResults, setBulkResults] = useState<BulkResultItem[] | null>(null);
  const [failedItems, setFailedItems] = useState<FailedBulkItem[]>([]);
  const [restoredDraft, setRestoredDraft] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  /** Monotonic id of the current run. runGeneration bumps it when it starts;
   *  discardActiveRun bumps it when the user abandons the flow. A run whose
   *  captured id no longer matches is an orphan and must stop writing any
   *  state or draft data — including results from requests that were already
   *  in flight when the run was discarded. */
  const runIdRef = useRef(0);
  /** Synchronous re-entrancy guard for handleGenerateAll/retryFailed.
   *  `bulkGenerating` state alone can't close the window between a click and
   *  React's next commit (same reason DownloadPdfButton uses an inFlightRef). */
  const inFlightRef = useRef(false);

  // Restore a previous run (e.g. after an accidental refresh) so finished work isn't lost.
  useEffect(() => {
    const draft = loadDraft();
    if (!draft) return;
    setBulkSubject((prev) => prev || draft.subject);
    // A Technology Stack draft was saved as several known technologies
    // joined with STACK_SEPARATOR (see effectiveBulkLanguage) — restore
    // straight into stack mode instead of forcing it through
    // deriveLanguageSelection, which only knows about the single-language
    // select and would otherwise restore it as one giant "Other" value.
    if (draft.language.includes(STACK_SEPARATOR)) {
      setGenerationMode("stack");
      setStack(draft.language.split(STACK_SEPARATOR));
    } else {
      const { language: restoredLanguage, customLanguage: restoredCustomLanguage } =
        deriveLanguageSelection(draft.language);
      setBulkLanguage(restoredLanguage);
      setBulkCustomLanguage(restoredCustomLanguage);
    }
    setBulkResults(draft.results);
    setRestoredDraft(true);
  }, []);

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

  const fetchOnePractical = useCallback(
    async (
      p: BulkItem,
      signal: AbortSignal,
      /** Position within this job, plus the job's Accurate/Fast intent and
       *  which reassignment round this is. Sent so the server can spread a
       *  large manual across providers' separate quotas instead of draining
       *  one, and so a practical that already failed starts somewhere else.
       *  Purely advisory — none of it can widen any server-side limit. */
      bulk?: { index: number; total: number; mode: BulkMode; attempt: number }
    ): Promise<BulkResultItem> => {
      // Retry with backoff when the server rate-limits us mid-run.
      for (let attempt = 0; ; attempt++) {
        const res = await fetch("/api/generate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            subject: bulkSubject.trim(),
            practicalNumber: p.number,
            aim: p.aim.trim(),
            language: effectiveBulkLanguage,
            sections: toRequestSections(sections),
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
        if (res.status === 429 && attempt < RATE_LIMIT_BACKOFFS_MS.length) {
          await sleep(RATE_LIMIT_BACKOFFS_MS[attempt], signal);
          if (signal.aborted) throw new DOMException("Aborted", "AbortError");
          continue;
        }
        const result = await readApiResponse<PracticalResult>(res);
        if (!result.ok) throw new Error(result.error);
        return { practicalNumber: p.number, result: result.data };
      }
    },
    [bulkSubject, effectiveBulkLanguage, sections, bulkEnvironment, bulkTerminalOs, referenceProfile, additionalInstructions]
  );

  const commitResults = useCallback(
    (results: BulkResultItem[]) => {
      const sorted = [...results].sort((a, b) => a.practicalNumber - b.practicalNumber);
      setBulkResults(sorted.length > 0 ? sorted : null);
      if (sorted.length > 0) {
        saveDraft({
          subject: bulkSubject,
          language: effectiveBulkLanguage,
          results: sorted,
          savedAt: Date.now()
        });
      }
    },
    [bulkSubject, effectiveBulkLanguage]
  );

  /** Generates every item in `list`, merging into `existing`. Each success is
   *  committed (state + draft) immediately, so a later failure, cancel, or
   *  refresh can never cost already-finished practicals. */
  const runGeneration = useCallback(
    async (list: BulkItem[], existing: BulkResultItem[]) => {
      const runId = ++runIdRef.current;
      // True once the user has abandoned this run (method switch / start
      // over). Distinct from plain Cancel: a cancelled run still reports its
      // partial outcome below; a stale run must go silent entirely, because
      // the state it would write belongs to a context that no longer exists.
      const isStale = () => runIdRef.current !== runId;
      const controller = new AbortController();
      abortRef.current = controller;
      setBulkGenerating(true);
      setBulkError(null);
      setRestoredDraft(false);

      const jobStartedAt = performance.now();
      // Chunks carry their ORIGINAL position, which is the only thing the
      // recombine keys off. Under Fast-mode concurrency the workers finish in
      // whatever order the providers respond, so ordering can no longer be a
      // side effect of the loop the way it was when this ran sequentially.
      const chunks: BulkChunk<BulkItem>[] = list.map((item, index) => ({ index, item }));

      const summary = await runBulkJob<BulkItem, BulkResultItem>({
        chunks,
        mode: bulkMode,
        signal: controller.signal,
        // A whole-run cancellation must not burn the reassignment budget:
        // there is nothing to reassign to. A per-request TIMEOUT also surfaces
        // as an AbortError but leaves controller.signal unaborted, and that
        // one IS worth reassigning — same distinction the old loop drew.
        isFatal: (e) =>
          e instanceof DOMException && e.name === "AbortError" && controller.signal.aborted,
        runOne: (item, context: RunAttemptContext) =>
          fetchOnePractical(item, controller.signal, {
            index: context.index,
            total: context.total,
            mode: context.mode,
            attempt: context.attempt
          }),
        onResult: (ordered) => {
          if (isStale()) return;
          // Persist on every success — a finished practical must survive
          // anything that happens to the rest of the batch. `ordered` is
          // already sorted by original index, so a mid-run refresh never
          // restores a scrambled draft.
          commitResults([...existing, ...ordered.map((r) => r.value)]);
        },
        onSettled: (outcome, completed, total) => {
          if (isStale()) return;
          if (outcome.ok) incrementPracticals(1);
          setBulkProgress({
            current: Math.min(completed + 1, total),
            total,
            phase: "generating"
          });
        },
        // The pacer replaced the old fixed inter-request sleep, so it is now
        // the thing that makes a job visibly wait. Keep reporting that as the
        // existing "pausing" phase rather than letting the bar sit still.
        onPacing: (waiting) => {
          if (isStale()) return;
          setBulkProgress((prev) =>
            prev ? { ...prev, phase: waiting ? "pausing" : "generating" } : prev
          );
        }
      });

      if (isStale()) return;

      const results: BulkResultItem[] = [...existing, ...summary.results.map((r) => r.value)];
      const cancelled = summary.cancelled;
      const failed: FailedBulkItem[] = summary.failures.map(({ index, error }) => ({
        ...list[index],
        error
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

      setFailedItems(failed);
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
    [bulkMode, commitResults, fetchOnePractical]
  );

  async function handleGenerateAll() {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    try {
      setBulkError(null);

      // Validate (and, for paste, parse) BEFORE touching existing results or
      // the saved draft. Restored work must survive every path that doesn't
      // actually start a generation run.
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
      // Checked BEFORE the destructive reset below, so a numbering mistake
      // never costs the user their previous batch or saved draft.
      const numberingError = validateBulkNumbering(list);
      if (numberingError) {
        setBulkGenerating(false);
        setBulkProgress(null);
        setBulkError(numberingError);
        return;
      }

      list.sort((a, b) => a.number - b.number);

      // Every input is valid and a run is definitely starting — only now is
      // it safe to discard the previous batch and its saved draft. The first
      // successful practical re-creates the draft.
      setBulkResults(null);
      setFailedItems([]);
      resetScreenshots();
      clearDraft();

      await runGeneration(list, []);
    } finally {
      inFlightRef.current = false;
    }
  }

  async function retryFailed() {
    if (inFlightRef.current || failedItems.length === 0 || bulkGenerating) return;
    inFlightRef.current = true;
    try {
      const list = [...failedItems].sort((a, b) => a.number - b.number);
      setFailedItems([]);
      // Merging into the existing results: retried successes are committed
      // incrementally alongside them, and retried failures leave them intact.
      await runGeneration(list, bulkResults ?? []);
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
   *  orphan stale — it stops before its next state or draft write — and the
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
    // Silence the run BEFORE clearing: a still-live orphan could otherwise
    // re-save the draft this function is about to clear.
    discardActiveRun();
    setBulkResults(null);
    setBulkError(null);
    setFilePreview(null);
    setFileName(null);
    setPasteText("");
    setFailedItems([]);
    setRestoredDraft(false);
    resetScreenshots();
    clearDraft();
  }

  function resetAll() {
    discardActiveRun();
    setBulkSubject("");
    setBulkLanguage("Python");
    setBulkCustomLanguage("");
    setGenerationMode("single");
    setStack([]);
    setBulkMode(DEFAULT_BULK_MODE);
    setBulkEnvironment("auto");
    setBulkTerminalOsState(DEFAULT_TERMINAL_OS);
    setShowExecutionPath(false);
    setExecutionPath("");
    setAdditionalInstructions("");
    setSubmitAttempted(false);
    setBulkRows([{ id: newId(), practicalNumber: 1, aim: "" }]);
    setPasteText("");
    setFilePreview(null);
    setFileName(null);
    setBulkResults(null);
    setBulkError(null);
    setBulkGenerating(false);
    setBulkProgress(null);
    setFailedItems([]);
    setRestoredDraft(false);
    resetScreenshots();
    clearDraft();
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
    bulkLanguage,
    setBulkLanguage,
    bulkCustomLanguage,
    setBulkCustomLanguage,
    generationMode,
    setGenerationMode,
    stack,
    setStack,
    bulkMode,
    setBulkMode,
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
    failedItems,
    restoredDraft,
    bulkPracticalsList,
    handleGenerateAll,
    retryFailed,
    cancelBulk,
    addBulkRow,
    removeBulkRow,
    updateBulkRow,
    onFileChange,
    resetMethodSwitch,
    resetAll,
    editParsedAimsInOneByOne
  };
}

export type BulkPracticalGenerationState = ReturnType<typeof useBulkPracticalGeneration>;
