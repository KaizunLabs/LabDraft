"use client";

import { useMemo, useState } from "react";
import { incrementPracticals } from "@/lib/labdraft-stats";
import type { PracticalLanguage, PracticalResult } from "@/lib/ai-types";

export function useSinglePracticalForm() {
  const [subject, setSubject] = useState("");
  const [practicalNumber, setPracticalNumber] = useState<number>(1);
  const [aim, setAim] = useState("");
  const [language, setLanguage] = useState<PracticalLanguage>("Python");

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
        body: JSON.stringify({ subject, practicalNumber, aim, language })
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
    loading,
    error,
    result,
    canGenerate,
    handleGenerate,
    resetOutput
  };
}

export type SinglePracticalFormState = ReturnType<typeof useSinglePracticalForm>;
