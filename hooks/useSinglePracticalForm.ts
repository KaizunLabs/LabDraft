"use client";

import { useEffect, useMemo, useState } from "react";
import { incrementPracticals } from "@/lib/labdraft-stats";
import { OPTIONAL_SECTIONS, type PracticalLanguage, type PracticalResult, type PracticalSection } from "@/lib/ai-types";
import { loadSectionPrefs, saveSectionPrefs, toRequestSections } from "@/lib/sectionPrefs";

export function useSinglePracticalForm() {
  const [subject, setSubject] = useState("");
  const [practicalNumber, setPracticalNumber] = useState<number>(1);
  const [aim, setAim] = useState("");
  const [language, setLanguage] = useState<PracticalLanguage>("Python");
  const [sections, setSectionsState] = useState<PracticalSection[]>([...OPTIONAL_SECTIONS]);

  // Restore last-used section selection after mount (avoids SSR mismatch).
  useEffect(() => {
    setSectionsState(loadSectionPrefs());
  }, []);

  function setSections(next: PracticalSection[]) {
    setSectionsState(next);
    saveSectionPrefs(next);
  }

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PracticalResult | null>(null);

  const canGenerate = useMemo(() => {
    return (
      subject.trim().length > 0 &&
      Number.isFinite(practicalNumber) &&
      practicalNumber > 0 &&
      aim.trim().length > 0 &&
      language.length > 0
    );
  }, [subject, practicalNumber, aim, language]);

  async function handleGenerate() {
    if (!canGenerate) return;
    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subject,
          practicalNumber,
          aim,
          language,
          sections: toRequestSections(sections)
        })
      });

      const data = (await res.json()) as { error?: string } & Partial<PracticalResult>;
      if (!res.ok) {
        throw new Error(data.error ?? "Generation failed. Please try again.");
      }

      setResult(data as PracticalResult);
      incrementPracticals(1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Generation failed. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  function resetOutput() {
    setError(null);
    setResult(null);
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
    sections,
    setSections,
    loading,
    error,
    result,
    canGenerate,
    handleGenerate,
    resetOutput
  };
}

export type SinglePracticalFormState = ReturnType<typeof useSinglePracticalForm>;
