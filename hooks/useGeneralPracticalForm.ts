"use client";

import { useMemo, useRef, useState } from "react";
import { incrementPracticals } from "@/lib/labdraft-stats";
import { GENERAL_CATEGORIES, type GeneralPracticalResult } from "@/lib/general-practical";
import {
  CLIENT_FETCH_TIMEOUT_MS,
  friendlyFetchErrorMessage,
  postWithRateLimitRetry,
  readApiResponse
} from "@/lib/api-client";
import { validateGeneralForm, type FieldErrors } from "@/lib/validation";
import { useScreenshotMap } from "@/hooks/useScreenshotMap";
import type { ReferenceProfile } from "@/lib/reference-profile";

/** Mirrors useSinglePracticalForm's structure/contracts (re-entrancy ref,
 *  submitAttempted gating, resetOutput) for the General Practical Lab. */
export type GeneralPracticalFormInitial = {
  /** A valid category+subject pair resolved from a deep link — see
   *  lib/deep-link.ts, which never hands over a half-valid pair. */
  category?: string;
  subject?: string;
};

export function useGeneralPracticalForm(initial?: GeneralPracticalFormInitial) {
  const [category, setCategoryState] = useState<string>(initial?.category ?? GENERAL_CATEGORIES[0].id);
  const [subject, setSubject] = useState<string>(initial?.subject ?? GENERAL_CATEGORIES[0].subjects[0]);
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

  // Figure slots for AI-attached section figures (tables/diagrams), keyed by
  // lib/screenshots.ts's figureSlotKey. Session-only and reset on every new
  // generation — same contract as the programming form's screenshot map.
  const {
    screenshots,
    autoScreenshots,
    setAutoScreenshots,
    attachScreenshot,
    autoAttachScreenshot,
    removeScreenshot,
    resetScreenshots
  } = useScreenshotMap();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<GeneralPracticalResult | null>(null);
  const [saveContext, setSaveContext] = useState<{ title: string; subject: string; prompt: string; metadata: Record<string, unknown> } | null>(null);
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [referenceProfile, setReferenceProfile] = useState<ReferenceProfile | undefined>(undefined);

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
    resetScreenshots();

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), CLIENT_FETCH_TIMEOUT_MS);

    try {
      // Retries once/twice with backoff on a 429 instead of failing outright
      // on a transient rate limit — matches the bulk general hook, which
      // already retries mid-run; a single generation had no equivalent.
      const res = await postWithRateLimitRetry(
        "/api/generate-general",
        {
          category,
          subject,
          practicalNumber,
          title: title.trim(),
          ...(aim.trim() ? { aim: aim.trim() } : {}),
          ...(instructions.trim() ? { instructions: instructions.trim() } : {}),
          ...(referenceProfile ? { referenceProfile } : {})
        },
        controller.signal
      );

      const parsed = await readApiResponse<GeneralPracticalResult>(res, "Generation failed. Please try again.");
      if (!parsed.ok) throw new Error(parsed.error);

      setResult(parsed.data);
      setSaveContext({ title: title.trim(), subject, prompt: aim.trim() || title.trim(), metadata: { practicalNumber, category, source: "generated" } });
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
    resetScreenshots();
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
    saveContext,
    canGenerate,
    fieldErrors,
    submitAttempted,
    handleGenerate,
    resetOutput,
    screenshots,
    autoScreenshots,
    setAutoScreenshots,
    attachScreenshot,
    autoAttachScreenshot,
    removeScreenshot,
    referenceProfile,
    setReferenceProfile
  };
}

export type GeneralPracticalFormState = ReturnType<typeof useGeneralPracticalForm>;
