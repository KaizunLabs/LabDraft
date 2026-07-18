"use client";

import { useMemo, useRef, useState } from "react";
import { incrementPracticals } from "@/lib/labdraft-stats";
import { GENERAL_CATEGORIES, type GeneralPracticalResult } from "@/lib/general-practical";
import { CLIENT_FETCH_TIMEOUT_MS, friendlyFetchErrorMessage, readApiResponse } from "@/lib/api-client";
import { validateGeneralForm, type FieldErrors } from "@/lib/validation";

/** Mirrors useSinglePracticalForm's structure/contracts (re-entrancy ref,
 *  submitAttempted gating, resetOutput) for the General Practical Lab. */
export function useGeneralPracticalForm() {
  const [category, setCategoryState] = useState<string>(GENERAL_CATEGORIES[0].id);
  const [subject, setSubject] = useState<string>(GENERAL_CATEGORIES[0].subjects[0]);
  const [practicalNumber, setPracticalNumber] = useState<number>(1);
  const [title, setTitle] = useState("");
  const [aim, setAim] = useState("");
  const [instructions, setInstructions] = useState("");

  // Switching category re-points the subject at the new category's first
  // entry — the old subject isn't valid (or meaningful) under the new one.
  function setCategory(nextId: string) {
    setCategoryState(nextId);
    const next = GENERAL_CATEGORIES.find((c) => c.id === nextId);
    if (next && !next.subjects.includes(subject)) {
      setSubject(next.subjects[0]);
    }
  }

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<GeneralPracticalResult | null>(null);
  const [submitAttempted, setSubmitAttempted] = useState(false);

  const fieldErrors: FieldErrors = useMemo(
    () => validateGeneralForm({ category, subject, practicalNumber, title, aim, instructions }),
    [category, subject, practicalNumber, title, aim, instructions]
  );
  const canGenerate = Object.keys(fieldErrors).length === 0;

  // Synchronous re-entrancy guard — see useSinglePracticalForm for why a ref
  // (not `loading` state) is what actually closes the double-click window.
  const inFlightRef = useRef(false);

  async function handleGenerate() {
    if (inFlightRef.current) return;
    if (!canGenerate) {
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
      const res = await fetch("/api/generate-general", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category,
          subject,
          practicalNumber,
          title: title.trim(),
          ...(aim.trim() ? { aim: aim.trim() } : {}),
          ...(instructions.trim() ? { instructions: instructions.trim() } : {})
        }),
        signal: controller.signal
      });

      const parsed = await readApiResponse<GeneralPracticalResult>(res, "Generation failed. Please try again.");
      if (!parsed.ok) throw new Error(parsed.error);

      setResult(parsed.data);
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
    category,
    setCategory,
    subject,
    setSubject,
    practicalNumber,
    setPracticalNumber,
    title,
    setTitle,
    aim,
    setAim,
    instructions,
    setInstructions,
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

export type GeneralPracticalFormState = ReturnType<typeof useGeneralPracticalForm>;
