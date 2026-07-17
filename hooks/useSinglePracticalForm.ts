"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { incrementPracticals } from "@/lib/labdraft-stats";
import { OPTIONAL_SECTIONS, type PracticalLanguage, type PracticalResult, type PracticalSection } from "@/lib/ai-types";
import { loadSectionPrefs, saveSectionPrefs, toRequestSections } from "@/lib/sectionPrefs";
import { CLIENT_FETCH_TIMEOUT_MS, friendlyFetchErrorMessage, readApiResponse } from "@/lib/api-client";
import { validateSingleForm, type FieldErrors } from "@/lib/validation";
import { resolveLanguage } from "@/lib/language";

export function useSinglePracticalForm() {
  const [subject, setSubject] = useState("");
  const [practicalNumber, setPracticalNumber] = useState<number>(1);
  const [aim, setAim] = useState("");
  const [language, setLanguage] = useState<PracticalLanguage>("Python");
  // Free-text field, only meaningful (and only validated) while language === "Other".
  const [customLanguage, setCustomLanguage] = useState("");
  const [sections, setSectionsState] = useState<PracticalSection[]>([...OPTIONAL_SECTIONS]);

  // Restore last-used section selection after mount (avoids SSR mismatch).
  useEffect(() => {
    setSectionsState(loadSectionPrefs());
  }, []);

  function setSections(next: PracticalSection[]) {
    setSectionsState(next);
    saveSectionPrefs(next);
  }

  // Off by default; purely a display element (never sent to the AI or stored
  // in `result`) and never persisted — it only affects the current generation.
  const [showExecutionPath, setShowExecutionPath] = useState(false);
  const [executionPath, setExecutionPath] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PracticalResult | null>(null);

  // Revealed once the user has tried to submit an invalid form — not on
  // every keystroke, which would flag an empty required field the instant
  // it's focused, before the user has had a chance to fill it in.
  const [submitAttempted, setSubmitAttempted] = useState(false);

  const fieldErrors: FieldErrors = useMemo(
    () => validateSingleForm({ subject, aim, language, practicalNumber, customLanguage }),
    [subject, aim, language, practicalNumber, customLanguage]
  );
  const canGenerate = Object.keys(fieldErrors).length === 0;

  // The single language string every downstream consumer (API request, PDF,
  // DOCX) actually uses — "Other" is resolved away right here, so nothing
  // past this point needs to know the select even has that option.
  const effectiveLanguage = useMemo(
    () => resolveLanguage(language, customLanguage),
    [language, customLanguage]
  );

  // Synchronous re-entrancy guard: `loading` (state) can't close the window
  // between a click and React's next commit, so a fast double-click or a
  // script firing clicks faster than a frame could both read the same stale
  // `loading=false` and both proceed. A ref mutates immediately, closing
  // that window regardless of render timing — same pattern used by
  // DownloadPdfButton and the bulk hook's handleGenerateAll.
  const inFlightRef = useRef(false);

  async function handleGenerate() {
    if (inFlightRef.current) return;
    if (!canGenerate) {
      // Not a generation failure — `error` stays reserved for actual
      // request failures (network/timeout/API). The form renders its own
      // "fix the highlighted fields" notice straight from fieldErrors.
      setSubmitAttempted(true);
      return;
    }
    inFlightRef.current = true;
    setLoading(true);
    setError(null);
    setResult(null);

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), CLIENT_FETCH_TIMEOUT_MS);

    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subject: subject.trim(),
          practicalNumber,
          aim: aim.trim(),
          language: effectiveLanguage,
          sections: toRequestSections(sections)
        }),
        signal: controller.signal
      });

      const result = await readApiResponse<PracticalResult>(res, "Generation failed. Please try again.");
      if (!result.ok) throw new Error(result.error);

      setResult(result.data);
      incrementPracticals(1);
    } catch (e) {
      setError(friendlyFetchErrorMessage(e, "Generation failed. Please try again."));
    } finally {
      clearTimeout(timeoutId);
      inFlightRef.current = false;
      setLoading(false);
    }
  }

  function resetOutput() {
    setError(null);
    setResult(null);
    setSubmitAttempted(false);
  }

  return {
    subject,
    setSubject,
    practicalNumber,
    setPracticalNumber,
    aim,
    setAim,
    language,
    setLanguage,
    customLanguage,
    setCustomLanguage,
    effectiveLanguage,
    sections,
    setSections,
    showExecutionPath,
    setShowExecutionPath,
    executionPath,
    setExecutionPath,
    loading,
    error,
    result,
    canGenerate,
    fieldErrors,
    submitAttempted,
    handleGenerate,
    resetOutput
  };
}

export type SinglePracticalFormState = ReturnType<typeof useSinglePracticalForm>;
