"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { incrementPracticals } from "@/lib/labdraft-stats";
import {
  OPTIONAL_SECTIONS,
  resolveEffectiveEnvironment,
  DEFAULT_TERMINAL_OS,
  type PracticalEnvironment,
  type ProgramInputMode,
  type TerminalOs,
  type PracticalLanguage,
  type PracticalResult,
  type PracticalSection
} from "@/lib/ai-types";
import { loadSectionPrefs, saveSectionPrefs, toRequestSections } from "@/lib/sectionPrefs";
import {
  CLIENT_FETCH_TIMEOUT_MS,
  friendlyFetchErrorMessage,
  postWithRateLimitRetry,
  readApiResponse
} from "@/lib/api-client";
import { validateSingleForm, type FieldErrors } from "@/lib/validation";
import { resolveLanguage } from "@/lib/language";
import { useScreenshotMap } from "@/hooks/useScreenshotMap";
import { joinStack, type GenerationMode } from "@/lib/technologies";
import type { ReferenceProfile } from "@/lib/reference-profile";
import { loadTerminalOsPreference } from "@/lib/terminal-os-preference";
import { suggestedLanguageForSubject } from "@/lib/subjects/language-suggestion";
import type { SubjectOption } from "@/lib/subjects/search";

/** Pre-selection supplied by a deep link (global search / hero CTA). Applied
 *  as the initial state only — the user is free to change anything after
 *  landing, and nothing here re-applies on re-render. */
export type SinglePracticalFormInitial = {
  language?: PracticalLanguage;
  subject?: string;
};

export function useSinglePracticalForm(initial?: SinglePracticalFormInitial) {
  const [subject, setSubject] = useState(initial?.subject ?? "");
  const [practicalNumber, setPracticalNumber] = useState<number>(1);
  const [aim, setAim] = useState("");
  const [language, setLanguage] = useState<PracticalLanguage>(initial?.language ?? "Python");
  const languageWasManuallyChangedRef = useRef(
    Boolean(initial?.language) && initial?.language !== suggestedLanguageForSubject(initial?.subject ?? "")
  );

  const selectSubject = useCallback((selected: SubjectOption) => {
    setSubject(selected.name);
    const suggestion = suggestedLanguageForSubject(selected.name);
    if (suggestion && !languageWasManuallyChangedRef.current) setLanguage(suggestion);
  }, []);

  const setLanguageManually = useCallback((next: PracticalLanguage) => {
    languageWasManuallyChangedRef.current = true;
    setLanguage(next);
  }, []);
  // Free-text field, only meaningful (and only validated) while language === "Other".
  const [customLanguage, setCustomLanguage] = useState("");

  // "single" preserves the pre-existing workflow untouched; "stack" swaps the
  // language select for a 2-4 technology multi-select (see TechMultiSelect).
  const [generationMode, setGenerationMode] = useState<GenerationMode>("single");
  const [stack, setStack] = useState<string[]>([]);

  const [programInputMode, setProgramInputMode] = useState<ProgramInputMode>("auto");
  const [programInputs, setProgramInputs] = useState("");
  // Optional free-text notes for the AI (tone/detail/style only — never sent
  // as commands the model must obey, see wrapUserInput in the API route).
  const [additionalInstructions, setAdditionalInstructions] = useState("");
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

  // "auto" (the default) infers ide/linux/kali from the language — nobody
  // who never touches this sees any change in behavior. See
  // resolveEffectiveEnvironment (lib/ai-types.ts).
  const [environment, setEnvironment] = useState<PracticalEnvironment>("auto");
  // Which desktop the auto-rendered terminal figures imitate. Defaults to
  // Windows (see DEFAULT_TERMINAL_OS) — most students submitting a lab manual
  // are on one, and the previous macOS-only look was the odd default.
  const [terminalOs, setTerminalOsState] = useState<TerminalOs>(DEFAULT_TERMINAL_OS);
  // Screenshot slots for terminal-environment steps, keyed by
  // lib/screenshots.ts's screenshotSlotKey. Session-only — never persisted,
  // reset on every new generation. Auto-rendered tool-skin captures and
  // user uploads share one map (see useScreenshotMap).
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

  // Account settings are synchronized into this browser preference on the
  // settings page. Restore it after mount to avoid an SSR hydration mismatch.
  useEffect(() => {
    setTerminalOsState(loadTerminalOsPreference());
  }, []);

  /** Changing the terminal style changes how the figures are DRAWN, so the
   *  already-rendered auto captures are dropped and refilled from the new
   *  spec. Without this the preview and the export would keep showing the
   *  previous desktop's chrome. User uploads are untouched. */
  const setTerminalOs = useCallback(
    (next: TerminalOs) => {
      setTerminalOsState(next);
      refreshAutoScreenshots();
    },
    [refreshAutoScreenshots]
  );

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PracticalResult | null>(null);
  const [saveContext, setSaveContext] = useState<{ subject: string; language: string; prompt: string; metadata: Record<string, unknown> } | null>(null);

  // Revealed once the user has tried to submit an invalid form — not on
  // every keystroke, which would flag an empty required field the instant
  // it's focused, before the user has had a chance to fill it in.
  const [submitAttempted, setSubmitAttempted] = useState(false);

  const fieldErrors: FieldErrors = useMemo(
    () =>
      validateSingleForm({
        subject,
        aim,
        language,
        practicalNumber,
        customLanguage,
        generationMode,
        stack,
        instructions: additionalInstructions
      }),
    [subject, aim, language, practicalNumber, customLanguage, generationMode, stack, additionalInstructions]
  );
  const canGenerate = Object.keys(fieldErrors).length === 0;

  // The single language string every downstream consumer (API request, PDF,
  // DOCX) actually uses — "Other" is resolved away right here, and a
  // Technology Stack selection is joined into the same kind of string Code
  // Studio already sends, so nothing past this point needs to know which
  // generation mode produced it.
  const effectiveLanguage = useMemo(
    () => (generationMode === "stack" ? joinStack(stack) : resolveLanguage(language, customLanguage)),
    [generationMode, stack, language, customLanguage]
  );

  // Resolved once here (client) using the exact same pure function the
  // server uses, so the PDF/DOCX exports (which need a concrete ide/linux/
  // kali, not "auto") always match what the server actually generated.
  const effectiveEnvironment = useMemo(
    () => resolveEffectiveEnvironment(environment, effectiveLanguage, subject),
    [environment, effectiveLanguage, subject]
  );

  // Synchronous re-entrancy guard: `loading` (state) can't close the window
  // between a click and React's next commit, so a fast double-click or a
  // script firing clicks faster than a frame could both read the same stale
  // `loading=false` and both proceed. A ref mutates immediately, closing
  // that window regardless of render timing — same pattern used by
  // DownloadPdfButton and the bulk hook's handleGenerateAll.
  const inFlightRef = useRef(false);

  async function handleGenerate(e?: React.FormEvent, referenceProfile?: ReferenceProfile) {
    if (e) e.preventDefault();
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
      // on a transient rate limit — bulk generation already does this; a
      // single generation had no equivalent until now.
      const res = await postWithRateLimitRetry(
        "/api/generate",
        {
          subject: subject.trim(),
          practicalNumber,
          aim: aim.trim(),
          language: effectiveLanguage,
          sections: toRequestSections(sections),
          programInputMode,
          environment,
          terminalOs,
          ...(referenceProfile ? { referenceProfile } : {}),
          ...(programInputMode === "interactive" && programInputs.trim()
            ? { programInputs: programInputs.trim() }
            : {}),
          ...(additionalInstructions.trim() ? { additionalInstructions: additionalInstructions.trim() } : {})
        },
        controller.signal
      );

      const result = await readApiResponse<PracticalResult>(res, "Generation failed. Please try again.");
      if (!result.ok) throw new Error(result.error);

      setResult(result.data);
      setSaveContext({ subject: subject.trim(), language: effectiveLanguage, prompt: aim.trim(), metadata: { practicalNumber, environment: effectiveEnvironment, terminalOs, sections: toRequestSections(sections), source: "generated" } });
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
    subject,
    setSubject,
    selectSubject,
    practicalNumber,
    setPracticalNumber,
    environment,
    setEnvironment,
    terminalOs,
    setTerminalOs,
    effectiveEnvironment,
    screenshots,
    includeScreenshots,
    setIncludeScreenshots,
    autoScreenshots,
    setAutoScreenshots,
    attachScreenshot,
    autoAttachScreenshot,
    removeScreenshot,
    aim,
    setAim,
    language,
    setLanguage: setLanguageManually,
    customLanguage,
    setCustomLanguage,
    generationMode,
    setGenerationMode,
    stack,
    setStack,
    effectiveLanguage,
    programInputMode,
    setProgramInputMode,
    programInputs,
    setProgramInputs,
    additionalInstructions,
    setAdditionalInstructions,
    sections,
    setSections,
    showExecutionPath,
    setShowExecutionPath,
    executionPath,
    setExecutionPath,
    loading,
    error,
    result,
    saveContext,
    canGenerate,
    fieldErrors,
    submitAttempted,
    handleGenerate,
    resetOutput
  };
}

export type SinglePracticalFormState = ReturnType<typeof useSinglePracticalForm>;
