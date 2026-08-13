"use client";

import { useAutoFigures, type PendingFigure } from "@/hooks/useAutoFigures";
import { useScreenshotMap } from "@/hooks/useScreenshotMap";
import { figureSlotKey } from "@/lib/screenshots";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { incrementPracticals } from "@/lib/labdraft-stats";
import {
  GENERAL_CATEGORIES,
  resolveGeneralCategoryId,
  type GeneralPracticalResult
} from "@/lib/general-practical";
import { CLIENT_FETCH_TIMEOUT_MS, friendlyFetchErrorMessage, readApiResponse } from "@/lib/api-client";
import { validateBulkGeneralForm, type FieldErrors } from "@/lib/validation";
import { withTimeout } from "@/lib/utils";
import type { ReferenceProfile } from "@/lib/reference-profile";

/**
 * General Practical Lab counterpart of hooks/useBulkPracticalGeneration.ts —
 * same input methods (one-by-one / paste / upload), same sequential
 * generate-with-backoff/retry/draft-persistence run loop, same re-entrancy
 * guards. Row/preview state deliberately keeps the field name `aim` (rather
 * than `title`) so PracticalBulkOneByOneEditor/PracticalBulkPasteEditor/
 * PracticalBulkUploadEditor — built for the Programming bulk flow — can be
 * reused here structurally unchanged; it's only renamed to `title` at the
 * point each item becomes a /api/generate-general request.
 */

export type BulkGeneralRow = { id: string; practicalNumber: number; aim: string };
export type BulkGeneralItem = { number: number; title: string };
export type BulkGeneralResultItem = { practicalNumber: number; title: string; result: GeneralPracticalResult };
export type FailedBulkGeneralItem = { number: number; title: string; error: string };
export type BulkGeneralProgressState = {
  current: number;
  total: number;
  phase: "generating" | "pausing" | "retrying";
} | null;

const DRAFT_KEY = "labdraft_bulk_general_results_draft";
const BASE_PAUSE_MS = 4000;
const RATE_LIMIT_BACKOFFS_MS = [10_000, 20_000];

type Draft = {
  category: string;
  subject: string;
  results: BulkGeneralResultItem[];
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

export type BulkGeneralInitial = {
  category?: string;
  subject?: string;
};

export function useBulkGeneralPracticalGeneration(
  bulkMethod: null | "onebyone" | "paste" | "upload",
  initial?: BulkGeneralInitial
) {
  const [bulkCategory, setBulkCategoryState] = useState<string>(initial?.category ?? GENERAL_CATEGORIES[0].id);
  const [bulkSubject, setBulkSubject] = useState<string>(
    initial?.subject ?? GENERAL_CATEGORIES[0].subjects[0]
  );

  function setBulkCategory(nextId: string) {
    setBulkCategoryState(nextId);
    const next = GENERAL_CATEGORIES.find((c) => c.id === nextId);
    if (next && !next.subjects.includes(bulkSubject)) {
      setBulkSubject(next.subjects[0]);
    }
  }

  // Applies to every practical in this batch — same scope as category/subject.
  const [additionalInstructions, setAdditionalInstructions] = useState("");
  const [referenceProfile, setReferenceProfile] = useState<ReferenceProfile | null>(null);

  const [submitAttempted, setSubmitAttempted] = useState(false);
  const fieldErrors: FieldErrors = useMemo(
    () =>
      validateBulkGeneralForm({
        category: bulkCategory,
        subject: bulkSubject,
        instructions: additionalInstructions
      }),
    [bulkCategory, bulkSubject, additionalInstructions]
  );

  const [bulkRows, setBulkRows] = useState<BulkGeneralRow[]>([{ id: newId(), practicalNumber: 1, aim: "" }]);
  const [pasteText, setPasteText] = useState("");
  const [filePreview, setFilePreview] = useState<{ number: number; aim: string }[] | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [fileParsing, setFileParsing] = useState(false);
  const [fileConfidence, setFileConfidence] = useState<"high" | "low" | null>(null);
  const [fileReason, setFileReason] = useState<string | null>(null);

  const [bulkGenerating, setBulkGenerating] = useState(false);
  const [bulkProgress, setBulkProgress] = useState<BulkGeneralProgressState>(null);
  const [bulkError, setBulkError] = useState<string | null>(null);
  const [bulkResults, setBulkResults] = useState<BulkGeneralResultItem[] | null>(null);

  // Section figures for the whole batch. This form never renders results on
  // screen, so the auto-render pass below is the only thing that fills them.
  const {
    screenshots,
    autoScreenshots,
    setAutoScreenshots,
    autoAttachScreenshot,
    resetScreenshots
  } = useScreenshotMap();
  const [failedItems, setFailedItems] = useState<FailedBulkGeneralItem[]>([]);
  const [restoredDraft, setRestoredDraft] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const runIdRef = useRef(0);
  const inFlightRef = useRef(false);

  useEffect(() => {
    const draft = loadDraft();
    if (!draft) return;
    // A draft can outlive the catalogue it was saved against. Restoring a
    // category id that no longer exists would leave the select showing a value
    // absent from its own options, and client validation would then reject the
    // batch as an invalid category — the user's saved work would be visible
    // but ungenerable. Resolving against the draft's own subject first means a
    // subject that merely changed discipline keeps its practical intact.
    const restoredCategory =
      resolveGeneralCategoryId(draft.category, draft.subject) ?? GENERAL_CATEGORIES[0].id;
    setBulkCategoryState((prev) => prev || restoredCategory);
    setBulkSubject((prev) => prev || draft.subject);
    setBulkResults(draft.results);
    setRestoredDraft(true);
  }, []);

  const bulkPracticalsList = useMemo(() => {
    if (bulkMethod === "onebyone") {
      return bulkRows
        .map((r) => ({ number: r.practicalNumber, title: r.aim.trim() }))
        .filter((r) => r.title.length > 0)
        .sort((a, b) => a.number - b.number);
    }
    if (bulkMethod === "upload" && filePreview?.length) {
      return filePreview.map((p) => ({ number: p.number, title: p.aim.trim() })).filter((p) => p.title);
    }
    return [];
  }, [bulkMethod, bulkRows, filePreview]);

  const fetchOnePractical = useCallback(
    async (p: BulkGeneralItem, signal: AbortSignal): Promise<BulkGeneralResultItem> => {
      for (let attempt = 0; ; attempt++) {
        const res = await fetch("/api/generate-general", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            category: bulkCategory,
            subject: bulkSubject,
            practicalNumber: p.number,
            title: p.title.trim(),
            ...(additionalInstructions.trim() ? { instructions: additionalInstructions.trim() } : {}),
            ...(referenceProfile ? { referenceProfile } : {})
          }),
          signal: withTimeout(signal, CLIENT_FETCH_TIMEOUT_MS)
        });
        if (res.status === 429 && attempt < RATE_LIMIT_BACKOFFS_MS.length) {
          await sleep(RATE_LIMIT_BACKOFFS_MS[attempt], signal);
          if (signal.aborted) throw new DOMException("Aborted", "AbortError");
          continue;
        }
        const result = await readApiResponse<GeneralPracticalResult>(res);
        if (!result.ok) throw new Error(result.error);
        return { practicalNumber: p.number, title: p.title.trim(), result: result.data };
      }
    },
    [bulkCategory, bulkSubject, additionalInstructions]
  );

  const commitResults = useCallback(
    (results: BulkGeneralResultItem[]) => {
      const sorted = [...results].sort((a, b) => a.practicalNumber - b.practicalNumber);
      setBulkResults(sorted.length > 0 ? sorted : null);
      if (sorted.length > 0) {
        saveDraft({ category: bulkCategory, subject: bulkSubject, results: sorted, savedAt: Date.now() });
      }
    },
    [bulkCategory, bulkSubject]
  );

  const runGeneration = useCallback(
    async (list: BulkGeneralItem[], existing: BulkGeneralResultItem[]) => {
      const runId = ++runIdRef.current;
      const isStale = () => runIdRef.current !== runId;
      const controller = new AbortController();
      abortRef.current = controller;
      setBulkGenerating(true);
      setBulkError(null);
      setRestoredDraft(false);

      const results: BulkGeneralResultItem[] = [...existing];
      const failed: FailedBulkGeneralItem[] = [];
      let cancelled = false;

      for (let i = 0; i < list.length; i++) {
        if (isStale()) return;
        if (controller.signal.aborted) {
          cancelled = true;
          failed.push(...list.slice(i).map((item) => ({ ...item, error: "Cancelled before generation" })));
          break;
        }
        setBulkProgress({ current: i + 1, total: list.length, phase: "generating" });
        try {
          const item = await fetchOnePractical(list[i], controller.signal);
          if (isStale()) return;
          results.push(item);
          commitResults(results);
          incrementPracticals(1);
        } catch (e) {
          if (isStale()) return;
          if (e instanceof DOMException && e.name === "AbortError" && controller.signal.aborted) {
            cancelled = true;
            failed.push(...list.slice(i).map((item) => ({ ...item, error: "Cancelled before generation" })));
            break;
          }
          failed.push({ ...list[i], error: friendlyFetchErrorMessage(e, "Unknown error") });
        }
        if (i < list.length - 1 && !controller.signal.aborted) {
          setBulkProgress({ current: i + 2, total: list.length, phase: "pausing" });
          await sleep(BASE_PAUSE_MS, controller.signal);
        }
      }

      if (isStale()) return;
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
    [commitResults, fetchOnePractical]
  );

  async function handleGenerateAll() {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    try {
      setBulkError(null);

      const formErrors = validateBulkGeneralForm({
        category: bulkCategory,
        subject: bulkSubject,
        instructions: additionalInstructions
      });
      if (Object.keys(formErrors).length > 0) {
        setSubmitAttempted(true);
        setBulkError(formErrors.category ?? formErrors.subject ?? formErrors.instructions);
        return;
      }

      let list: BulkGeneralItem[] = [];

      if (bulkMethod === "onebyone" || bulkMethod === "upload") {
        list = bulkPracticalsList;
      } else if (bulkMethod === "paste") {
        if (!pasteText.trim()) {
          setBulkError("Paste your practical titles first.");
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

          const parsedList = (data.practicals ?? []).map((p) => ({ number: p.number, title: p.aim.trim() }));
          if (parsedList.length === 0) throw new Error("No practicals found in pasted text.");

          if (data.confidence === "low") {
            setBulkRows(parsedList.map((p) => ({ id: newId(), practicalNumber: p.number, aim: p.title })));
            setBulkError(
              `⚠️ Low parsing confidence: "${data.reason || "unstructured text"}". We loaded the parsed titles below. Please review and edit them before generating.`
            );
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
        setBulkError("Add at least one practical with a title.");
        return;
      }

      list.sort((a, b) => a.number - b.number);

      setBulkResults(null);
      setFailedItems([]);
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
      await runGeneration(list, bulkResults ?? []);
    } finally {
      inFlightRef.current = false;
    }
  }

  function cancelBulk() {
    abortRef.current?.abort();
  }

  function discardActiveRun() {
    runIdRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    setBulkGenerating(false);
    setBulkProgress(null);
  }

  function addBulkRow() {
    const nextNum = bulkRows.length === 0 ? 1 : Math.max(...bulkRows.map((r) => r.practicalNumber)) + 1;
    setBulkRows((prev) => [...prev, { id: newId(), practicalNumber: nextNum, aim: "" }]);
  }

  function removeBulkRow(id: string) {
    setBulkRows((prev) => (prev.length <= 1 ? prev : prev.filter((r) => r.id !== id)));
  }

  function updateBulkRow(id: string, patch: Partial<Pick<BulkGeneralRow, "practicalNumber" | "aim">>) {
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

      const parsedList = (data.practicals ?? []).map((p) => ({ number: p.number, aim: p.aim.trim() }));

      setFilePreview(parsedList);
      setFileConfidence(data.confidence ?? null);
      setFileReason(data.reason ?? null);

      if (data.confidence === "low") {
        setBulkRows(parsedList.map((p) => ({ id: newId(), practicalNumber: p.number, aim: p.aim })));
        setBulkError(
          `⚠️ Low parsing confidence in "${file.name}": "${data.reason || "unstructured format"}". We loaded the titles below. Please review and edit them.`
        );
      }
    } catch (e) {
      setBulkError(friendlyFetchErrorMessage(e, "File parsing failed."));
    } finally {
      setFileParsing(false);
    }
  }

  function resetMethodSwitch() {
    discardActiveRun();
    setBulkResults(null);
    setBulkError(null);
    setFilePreview(null);
    setFileName(null);
    setPasteText("");
    setFailedItems([]);
    setRestoredDraft(false);
    clearDraft();
  }

  // Figures the model attached to any generated practical, flattened into
  // render jobs. Keyed by figureSlotKey(practicalNumber, sectionIndex) — the
  // exact key the PDF/DOCX builders look up, so a render lands where the
  // export expects it.
  const pendingFigures: PendingFigure[] = (bulkResults ?? []).flatMap((item) =>
    item.result.sections.flatMap((section, index) =>
      section.figure ? [{ slotKey: figureSlotKey(item.practicalNumber, index), spec: section.figure.spec }] : []
    )
  );
  useAutoFigures(pendingFigures, autoScreenshots, screenshots, autoAttachScreenshot);

  function resetAll() {
    discardActiveRun();
    resetScreenshots();
    setBulkCategoryState(GENERAL_CATEGORIES[0].id);
    setBulkSubject(GENERAL_CATEGORIES[0].subjects[0]);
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
    clearDraft();
  }

  function editParsedAimsInOneByOne() {
    if (!filePreview) return;
    discardActiveRun();
    setBulkRows(filePreview.map((p) => ({ id: newId(), practicalNumber: p.number, aim: p.aim })));
  }

  return {
    bulkCategory,
    setBulkCategory,
    bulkSubject,
    setBulkSubject,
    additionalInstructions,
    setAdditionalInstructions,
    fieldErrors,
    submitAttempted,
    bulkRows,
    bulkPracticalsList,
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
    referenceProfile,
    setReferenceProfile,
    handleGenerateAll,
    screenshots,
    autoScreenshots,
    setAutoScreenshots,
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

export type BulkGeneralPracticalGenerationState = ReturnType<typeof useBulkGeneralPracticalGeneration>;
