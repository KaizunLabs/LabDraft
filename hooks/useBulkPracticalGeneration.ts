"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { incrementPracticals } from "@/lib/labdraft-stats";
import { OPTIONAL_SECTIONS, type PracticalLanguage, type PracticalResult, type PracticalSection } from "@/lib/ai-types";
import { loadSectionPrefs, saveSectionPrefs, toRequestSections } from "@/lib/sectionPrefs";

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
/** Base pause between requests; the server allows 10/min so ~4s keeps us safely under. */
const BASE_PAUSE_MS = 4000;
/** Backoff waits after a 429 before retrying the same practical. */
const RATE_LIMIT_BACKOFFS_MS = [10_000, 20_000];

type Draft = {
  subject: string;
  language: PracticalLanguage;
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

export function useBulkPracticalGeneration(bulkMethod: BulkInputMethod) {
  const [bulkSubject, setBulkSubject] = useState("");
  const [bulkLanguage, setBulkLanguage] = useState<PracticalLanguage>("Python");
  const [sections, setSectionsState] = useState<PracticalSection[]>([...OPTIONAL_SECTIONS]);

  useEffect(() => {
    setSectionsState(loadSectionPrefs());
  }, []);

  const setSections = useCallback((next: PracticalSection[]) => {
    setSectionsState(next);
    saveSectionPrefs(next);
  }, []);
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

  // Restore a previous run (e.g. after an accidental refresh) so finished work isn't lost.
  useEffect(() => {
    const draft = loadDraft();
    if (!draft) return;
    setBulkSubject((prev) => prev || draft.subject);
    setBulkLanguage(draft.language);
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
    async (p: BulkItem, signal: AbortSignal): Promise<BulkResultItem> => {
      // Retry with backoff when the server rate-limits us mid-run.
      for (let attempt = 0; ; attempt++) {
        const res = await fetch("/api/generate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            subject: bulkSubject.trim(),
            practicalNumber: p.number,
            aim: p.aim,
            language: bulkLanguage,
            sections: toRequestSections(sections)
          }),
          signal
        });
        if (res.status === 429 && attempt < RATE_LIMIT_BACKOFFS_MS.length) {
          await sleep(RATE_LIMIT_BACKOFFS_MS[attempt], signal);
          if (signal.aborted) throw new DOMException("Aborted", "AbortError");
          continue;
        }
        const data = (await res.json()) as { error?: string } & Partial<PracticalResult>;
        if (!res.ok) throw new Error(data.error ?? `Failed practical ${p.number}`);
        return { practicalNumber: p.number, result: data as PracticalResult };
      }
    },
    [bulkSubject, bulkLanguage, sections]
  );

  const commitResults = useCallback(
    (results: BulkResultItem[]) => {
      const sorted = [...results].sort((a, b) => a.practicalNumber - b.practicalNumber);
      setBulkResults(sorted.length > 0 ? sorted : null);
      if (sorted.length > 0) {
        saveDraft({
          subject: bulkSubject,
          language: bulkLanguage,
          results: sorted,
          savedAt: Date.now()
        });
      }
    },
    [bulkSubject, bulkLanguage]
  );

  /** Generates every item in `list`, merging into `existing`. Keeps partial results on failure. */
  const runGeneration = useCallback(
    async (list: BulkItem[], existing: BulkResultItem[]) => {
      const controller = new AbortController();
      abortRef.current = controller;
      setBulkGenerating(true);
      setBulkError(null);
      setRestoredDraft(false);

      const results: BulkResultItem[] = [...existing];
      const failed: FailedBulkItem[] = [];
      let cancelled = false;

      for (let i = 0; i < list.length; i++) {
        if (controller.signal.aborted) {
          cancelled = true;
          failed.push(
            ...list.slice(i).map((item) => ({
              ...item,
              error: "Cancelled before generation"
            }))
          );
          break;
        }
        setBulkProgress({ current: i + 1, total: list.length, phase: "generating" });
        try {
          const item = await fetchOnePractical(list[i], controller.signal);
          results.push(item);
          incrementPracticals(1);
        } catch (e) {
          if (e instanceof DOMException && e.name === "AbortError") {
            cancelled = true;
            failed.push(
              ...list.slice(i).map((item) => ({
                ...item,
                error: "Cancelled before generation"
              }))
            );
            break;
          }
          const errorMsg = e instanceof Error ? e.message : "Unknown error";
          failed.push({ ...list[i], error: errorMsg });
        }
        if (i < list.length - 1 && !controller.signal.aborted) {
          setBulkProgress({ current: i + 2, total: list.length, phase: "pausing" });
          await sleep(BASE_PAUSE_MS, controller.signal);
        }
      }

      commitResults(results);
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
    setBulkError(null);
    setBulkResults(null);
    setFailedItems([]);
    clearDraft();

    if (!bulkSubject.trim()) {
      setBulkError("Subject name is required.");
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
          body: JSON.stringify({ text: pasteText })
        });
        const data = (await res.json()) as {
          practicals?: { number: number; aim: string }[];
          confidence?: "high" | "low";
          reason?: string;
          error?: string;
        };
        if (!res.ok) throw new Error(data.error ?? "Could not parse pasted text.");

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
        setBulkError(e instanceof Error ? e.message : "Parse failed.");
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

    list.sort((a, b) => a.number - b.number);
    await runGeneration(list, []);
  }

  async function retryFailed() {
    if (failedItems.length === 0 || bulkGenerating) return;
    const list = [...failedItems].sort((a, b) => a.number - b.number);
    setFailedItems([]);
    await runGeneration(list, bulkResults ?? []);
  }

  function cancelBulk() {
    abortRef.current?.abort();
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

    if (file.size > 10 * 1024 * 1024) {
      setBulkError("File is too large (max 10 MB).");
      return;
    }

    setFileName(file.name);
    setFileParsing(true);

    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch("/api/parse-file", {
        method: "POST",
        body: formData
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error ?? "Failed to parse file.");
      }

      const parsedList = (data.practicals ?? []).map((p: any) => ({
        number: p.number,
        aim: p.aim.trim()
      }));

      setFilePreview(parsedList);
      setFileConfidence(data.confidence);
      setFileReason(data.reason);

      if (data.confidence === "low") {
        setBulkRows(
          parsedList.map((p: any) => ({
            id: newId(),
            practicalNumber: p.number,
            aim: p.aim
          }))
        );
        setBulkError(`⚠️ Low parsing confidence in "${file.name}": "${data.reason || "unstructured format"}". We loaded the aims below. Please review and edit them.`);
      }
    } catch (e) {
      setBulkError(e instanceof Error ? e.message : "File parsing failed.");
    } finally {
      setFileParsing(false);
    }
  }

  function resetMethodSwitch() {
    setBulkResults(null);
    setBulkError(null);
    setFilePreview(null);
    setFileName(null);
    setPasteText("");
    setFailedItems([]);
    setRestoredDraft(false);
    clearDraft();
  }

  function resetAll() {
    cancelBulk();
    setBulkSubject("");
    setBulkLanguage("Python");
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
    sections,
    setSections,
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
