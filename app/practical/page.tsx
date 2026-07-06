"use client";

import { useCallback, useMemo, useState, type ChangeEvent } from "react";
import ChoiceCard from "@/components/ChoiceCard";
import DownloadCombinedLabManualButton from "@/components/DownloadCombinedLabManualButton";
import DownloadPdfButton from "@/components/DownloadPdfButton";
import LoadingSpinner from "@/components/LoadingSpinner";
import MainNavbar from "@/components/MainNavbar";
import GlassSelect from "@/components/GlassSelect";
import PageBackground, { type PageBackgroundVariant } from "@/components/PageBackground";
import PracticalWelcomeFx from "@/components/PracticalWelcomeFx";
import {
  IconClipboard,
  IconDocument,
  IconLayers,
  IconPlus,
  IconUpload
} from "@/components/PracticalIcons";
import ResultSections from "@/components/ResultSections";
import { incrementPracticals } from "@/lib/labdraft-stats";
import type { GeminiLanguage, GeminiPracticalResult } from "@/lib/gemini";

const languages: GeminiLanguage[] = ["Python", "C", "C++", "Java", "HTML/CSS", "SQL", "Other"];

const languageSelectOptions = languages.map((l) => ({ value: l, label: l }));

type EntryChoice = null | "single" | "multiple";
type BulkInputMethod = null | "onebyone" | "paste" | "upload";

type BulkRow = { id: string; practicalNumber: number; aim: string };

function newId() {
  return typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID()
    : String(Date.now() + Math.random());
}

function sleep(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
}

type BulkProgressState = { current: number; total: number; phase: "generating" | "pausing" } | null;

export default function PracticalGeneratorPage() {
  const [entryChoice, setEntryChoice] = useState<EntryChoice>(null);
  const [bulkMethod, setBulkMethod] = useState<BulkInputMethod>(null);

  const [subject, setSubject] = useState("");
  const [practicalNumber, setPracticalNumber] = useState<number>(1);
  const [aim, setAim] = useState("");
  const [language, setLanguage] = useState<GeminiLanguage>("Python");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<GeminiPracticalResult | null>(null);

  const [bulkSubject, setBulkSubject] = useState("");
  const [bulkLanguage, setBulkLanguage] = useState<GeminiLanguage>("Python");
  const [bulkRows, setBulkRows] = useState<BulkRow[]>([
    { id: newId(), practicalNumber: 1, aim: "" }
  ]);
  const [pasteText, setPasteText] = useState("");
  const [filePreview, setFilePreview] = useState<{ number: number; aim: string }[] | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);

  const [bulkGenerating, setBulkGenerating] = useState(false);
  const [bulkProgress, setBulkProgress] = useState<BulkProgressState>(null);
  const [bulkError, setBulkError] = useState<string | null>(null);
  const [bulkResults, setBulkResults] = useState<
    { practicalNumber: number; result: GeminiPracticalResult }[] | null
  >(null);

  const canGenerate = useMemo(() => {
    return (
      subject.trim().length > 0 &&
      Number.isFinite(practicalNumber) &&
      practicalNumber > 0 &&
      aim.trim().length > 0 &&
      language.length > 0
    );
  }, [subject, practicalNumber, aim, language]);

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

      const data = (await res.json()) as { error?: string } & Partial<GeminiPracticalResult>;
      if (!res.ok) {
        throw new Error(data.error ?? "Generation failed. Please try again.");
      }

      setResult(data as GeminiPracticalResult);
      incrementPracticals(1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Generation failed. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  const fetchOnePractical = useCallback(
    async (p: { number: number; aim: string }) => {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subject: bulkSubject.trim(),
          practicalNumber: p.number,
          aim: p.aim,
          language: bulkLanguage
        })
      });
      const data = (await res.json()) as { error?: string } & Partial<GeminiPracticalResult>;
      if (!res.ok) throw new Error(data.error ?? `Failed practical ${p.number}`);
      return { practicalNumber: p.number, result: data as GeminiPracticalResult };
    },
    [bulkSubject, bulkLanguage]
  );

  async function handleGenerateAll() {
    setBulkError(null);
    setBulkResults(null);

    if (!bulkSubject.trim()) {
      setBulkError("Subject name is required.");
      return;
    }

    let list: { number: number; aim: string }[] = [];

    if (bulkMethod === "onebyone") {
      list = bulkPracticalsList;
    } else if (bulkMethod === "upload") {
      list = bulkPracticalsList;
    } else if (bulkMethod === "paste") {
      if (!pasteText.trim()) {
        setBulkError("Paste your practical aims first.");
        return;
      }
      try {
        const res = await fetch("/api/parse-practicals", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: pasteText })
        });
        const data = (await res.json()) as {
          practicals?: { number: number; aim: string }[];
          error?: string;
        };
        if (!res.ok) throw new Error(data.error ?? "Could not parse pasted text.");
        list = (data.practicals ?? []).map((p) => ({
          number: p.number,
          aim: p.aim.trim()
        }));
        if (list.length === 0) throw new Error("No practicals found in pasted text.");
      } catch (e) {
        setBulkError(e instanceof Error ? e.message : "Parse failed.");
        return;
      }
    }

    if (list.length === 0) {
      setBulkError("Add at least one practical with an aim.");
      return;
    }

    list.sort((a, b) => a.number - b.number);

    setBulkGenerating(true);
    const results: { practicalNumber: number; result: GeminiPracticalResult }[] = [];

    try {
      for (let i = 0; i < list.length; i++) {
        setBulkProgress({ current: i + 1, total: list.length, phase: "generating" });
        const item = await fetchOnePractical(list[i]);
        results.push(item);
        incrementPracticals(1);
        if (i < list.length - 1) {
          setBulkProgress({ current: i + 2, total: list.length, phase: "pausing" });
          await sleep(8000);
        }
      }
      setBulkResults(results);
    } catch (e) {
      setBulkError(e instanceof Error ? e.message : "Bulk generation failed.");
    } finally {
      setBulkGenerating(false);
      setBulkProgress(null);
    }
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

  function onTxtFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    setFilePreview(null);
    setFileName(null);
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".txt")) {
      setBulkError("Please upload a .txt file only.");
      return;
    }
    setBulkError(null);
    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result ?? "");
      const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      setFilePreview(lines.map((aim, idx) => ({ number: idx + 1, aim })));
    };
    reader.readAsText(file);
  }

  const showWelcome = entryChoice === null;
  const showBulkMethodPicker = entryChoice === "multiple" && bulkMethod === null;
  const showSingleApp = entryChoice === "single";
  const showBulkApp = entryChoice === "multiple" && bulkMethod !== null;

  const bgVariant: PageBackgroundVariant = showWelcome
    ? "practical-welcome"
    : showBulkMethodPicker
      ? "practical-bulk-method"
      : showBulkApp
        ? "practical-bulk-form"
        : showSingleApp
          ? "practical-single"
          : "practical-welcome";

  return (
    <main className="page-fade-in relative min-h-screen bg-ld-bg text-ld-text">
      <PageBackground variant={bgVariant} />
      <MainNavbar />

      {showWelcome ? (
        <div className="modal-backdrop-ld modal-backdrop-ld-welcome relative animate-labdraft-modal-backdrop">
          <PracticalWelcomeFx variant="modal" />
          <div className="modal-panel-ld relative z-10 w-full max-w-xl p-6 animate-labdraft-modal-panel sm:p-10">
            <p className="section-kicker label-pulse-dot text-center">— LAB MANUAL GENERATOR</p>
            <h2 className="mt-2 text-center text-2xl font-bold tracking-tight text-ld-text sm:text-3xl">
              How many practicals do you want to generate?
            </h2>
            <p className="mx-auto mt-3 max-w-md text-center text-sm text-ld-text2">
              Choose one path. You can always refresh the page to switch later.
            </p>
            <div className="mt-8 grid gap-4 sm:grid-cols-2">
              <ChoiceCard
                title="Single Practical"
                description="One practical at a time — the full experience you already know."
                icon={<IconDocument />}
                onClick={() => {
                  setEntryChoice("single");
                  setBulkMethod(null);
                }}
              />
              <ChoiceCard
                title="Multiple Practicals"
                description="Build a full lab manual in one go and download a single combined PDF."
                icon={<IconLayers />}
                onClick={() => setEntryChoice("multiple")}
              />
            </div>
          </div>
        </div>
      ) : null}

      {showBulkMethodPicker ? (
        <div className="modal-backdrop-ld animate-labdraft-modal-backdrop">
          <div className="modal-panel-ld w-full max-w-3xl p-6 animate-labdraft-modal-panel sm:p-8">
            <button
              type="button"
              onClick={() => {
                setEntryChoice(null);
                setBulkMethod(null);
              }}
              className="text-sm font-medium text-ld-text2 transition-colors duration-200 hover:text-ld-text"
            >
              ← Back
            </button>
            <h2 className="mt-4 text-center text-xl font-bold text-ld-text sm:text-2xl">
              How do you want to input your aims?
            </h2>
            <p className="mt-2 text-center text-sm text-ld-text2">
              Pick one method. Subject and language apply to every practical.
            </p>
            <div className="mt-8 grid gap-4 sm:grid-cols-3">
              <ChoiceCard
                title="Add One by One"
                description="Add rows with practical number and aim. Add or remove as you go."
                icon={<IconPlus />}
                onClick={() => setBulkMethod("onebyone")}
              />
              <ChoiceCard
                title="Paste All at Once"
                description="Paste text like “Practical 1: …”. AI splits them automatically."
                icon={<IconClipboard />}
                onClick={() => setBulkMethod("paste")}
              />
              <ChoiceCard
                title="Upload a Text File"
                description="Each line in a .txt file is one practical aim, in order."
                icon={<IconUpload />}
                onClick={() => setBulkMethod("upload")}
              />
            </div>
          </div>
        </div>
      ) : null}

      <div className="relative z-[1] mx-auto max-w-5xl px-6 py-12 md:py-16">
        {showBulkApp ? (
          <div className="space-y-6 animate-labdraft-fade-up">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="section-kicker">— BULK GENERATION</p>
                <h1 className="mt-2 text-3xl font-extrabold tracking-[-0.02em] text-ld-text md:text-4xl">
                  Generate Your Lab Manual
                </h1>
                <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ld-text2 md:text-base">
                  One subject and one language for all practicals. Then generate and download one PDF.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setEntryChoice(null);
                    setBulkMethod(null);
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
                  }}
                  className="text-sm font-medium text-ld-text2 transition-colors duration-200 hover:text-ld-text"
                >
                  ← Start over
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBulkMethod(null);
                    setBulkResults(null);
                    setBulkError(null);
                    setFilePreview(null);
                    setFileName(null);
                    setPasteText("");
                  }}
                  className="text-sm font-medium text-ld-text2 transition-colors duration-200 hover:text-ld-text"
                >
                  Change input method
                </button>
              </div>
            </div>

            <section className="card-ld card-ld-static hover:!translate-y-0">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block sm:col-span-2">
                  <div className="mb-1 text-sm font-medium text-ld-text2">Subject name</div>
                  <input
                    value={bulkSubject}
                    onChange={(e) => setBulkSubject(e.target.value)}
                    className="input-ld"
                    type="text"
                    placeholder="e.g., Data Structures"
                  />
                </label>
                <div className="block sm:col-span-2">
                  <div className="mb-1 text-sm font-medium text-ld-text2">Programming language</div>
                  <GlassSelect
                    id="bulk-language"
                    ariaLabel="Programming language"
                    value={bulkLanguage}
                    onChange={(v) => setBulkLanguage(v as GeminiLanguage)}
                    options={languageSelectOptions}
                  />
                </div>
              </div>

              {bulkMethod === "onebyone" ? (
                <div className="mt-6 space-y-3">
                  {bulkRows.map((row) => (
                    <div
                      key={row.id}
                      className="panel-ld flex flex-col gap-3 sm:flex-row sm:items-end"
                    >
                      <label className="block shrink-0 sm:w-28">
                        <div className="mb-1 text-xs font-medium text-ld-text2">Practical no.</div>
                        <input
                          type="number"
                          min={1}
                          value={row.practicalNumber}
                          onChange={(e) =>
                            updateBulkRow(row.id, { practicalNumber: Number(e.target.value) })
                          }
                          className="input-ld py-2"
                        />
                      </label>
                      <label className="block min-w-0 flex-1">
                        <div className="mb-1 text-xs font-medium text-ld-text2">Aim</div>
                        <textarea
                          value={row.aim}
                          onChange={(e) => updateBulkRow(row.id, { aim: e.target.value })}
                          rows={2}
                          className="input-ld min-h-[72px] resize-y py-2 text-sm"
                          placeholder="Aim for this practical..."
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => removeBulkRow(row.id)}
                        disabled={bulkRows.length <= 1}
                        className="btn-ld-ghost shrink-0 px-3 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        Delete
                      </button>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={addBulkRow}
                    className="btn-ld-ghost inline-flex w-full items-center justify-center border-dashed sm:w-auto"
                  >
                    + Add Another Practical
                  </button>
                </div>
              ) : null}

              {bulkMethod === "paste" ? (
                <div className="mt-6">
                  <label className="block">
                    <div className="mb-1 text-sm font-medium text-ld-text2">Paste all aims</div>
                    <textarea
                      value={pasteText}
                      onChange={(e) => setPasteText(e.target.value)}
                      rows={10}
                      placeholder={`Practical 1: Write a program to...\nPractical 2: Write a program to...`}
                      className="input-ld min-h-[220px] resize-y font-mono text-sm"
                    />
                  </label>
                  <p className="mt-2 text-xs text-ld-muted">
                    Aims are parsed automatically when you click Generate All.
                  </p>
                </div>
              ) : null}

              {bulkMethod === "upload" ? (
                <div className="mt-6">
                  <label className="block">
                    <div className="mb-1 text-sm font-medium text-ld-text2">
                      Upload a .txt file
                    </div>
                    <input
                      type="file"
                      accept=".txt,text/plain"
                      onChange={onTxtFileChange}
                      className="block w-full text-sm text-ld-text2 file:mr-4 file:rounded-lg file:border-0 file:bg-ld-accent file:px-4 file:py-2 file:font-semibold file:text-ld-bg file:shadow-ldSoft file:transition-all file:duration-200 hover:file:brightness-110 hover:file:shadow-ldGlow"
                    />
                  </label>
                  {fileName ? (
                    <p className="mt-2 text-xs text-ld-text2">
                      Selected: <span className="font-medium text-ld-text">{fileName}</span>
                    </p>
                  ) : null}
                  {filePreview && filePreview.length > 0 ? (
                    <div className="panel-ld mt-4">
                      <div className="text-sm font-semibold text-ld-text">
                        Preview ({filePreview.length} practicals)
                      </div>
                      <ul className="mt-2 max-h-48 space-y-2 overflow-y-auto text-sm text-ld-text2">
                        {filePreview.map((p) => (
                          <li key={p.number} className="border-b border-ld-border pb-2 last:border-0">
                            <span className="font-medium text-ld-accent">#{p.number}</span>{" "}
                            <span className="line-clamp-2 text-ld-text">{p.aim}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </div>
              ) : null}

              {bulkError ? (
                <div className="panel-ld mt-4 p-3 text-sm text-ld-text">
                  {bulkError}
                </div>
              ) : null}

              {bulkGenerating && bulkProgress ? (
                <div className="mt-6">
                  <div className="mb-2 flex items-center justify-between gap-2 text-sm">
                    <span className="font-medium text-ld-text2">
                      {bulkProgress.phase === "pausing"
                        ? `Generating practical ${bulkProgress.current} of ${bulkProgress.total}... (pausing briefly between requests)`
                        : `Generating practical ${bulkProgress.current} of ${bulkProgress.total}...`}
                    </span>
                    <span className="shrink-0 font-semibold text-ld-accent">
                      {Math.round(
                        (Math.max(0, bulkProgress.current - 1) / bulkProgress.total) * 100
                      )}
                      %
                    </span>
                  </div>
                  <div className="progress-thin-track">
                    <div
                      className="progress-thin-fill"
                      style={{
                        width: `${(Math.max(0, bulkProgress.current - 1) / bulkProgress.total) * 100}%`
                      }}
                    />
                  </div>
                </div>
              ) : null}

              <div className="info-tip-coral mt-6 text-sm leading-relaxed text-ld-text2">
                <span className="font-semibold text-ld-text">Tip:</span> Bulk generation pauses
                briefly between practicals to stay within free API limits.
              </div>

              <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
                <button
                  type="button"
                  disabled={bulkGenerating || !bulkSubject.trim()}
                  onClick={handleGenerateAll}
                  className={`btn-ld-primary w-full sm:w-auto${bulkGenerating ? " animate-btn-pulse" : ""}`}
                >
                  {bulkGenerating ? (
                    <span className="inline-flex items-center gap-2">
                      <span className="spinner-thin spinner-on-light" />
                      Generating...
                    </span>
                  ) : (
                    "Generate All"
                  )}
                </button>
              </div>
            </section>

            {bulkResults && bulkResults.length > 0 ? (
              <section className="card-ld hover:!translate-y-0">
                <h2 className="text-lg font-semibold text-ld-text">Your lab manual is ready</h2>
                <p className="mt-1 text-sm text-ld-text2">
                  {bulkResults.length} practical{bulkResults.length !== 1 ? "s" : ""} generated in
                  order.
                </p>
                <div className="mt-4">
                  <DownloadCombinedLabManualButton
                    subject={bulkSubject}
                    language={bulkLanguage}
                    items={bulkResults}
                  />
                </div>
              </section>
            ) : null}
          </div>
        ) : null}

        {showSingleApp ? (
          <div className="relative z-[1] mx-auto mt-6 max-w-4xl space-y-6 animate-labdraft-fade-up">
            <section className="card-ld card-ld-static hover:!translate-y-0">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <p className="section-kicker">— SINGLE PRACTICAL</p>
                  <h1 className="mt-2 text-3xl font-extrabold tracking-[-0.02em] text-ld-text md:text-4xl">
                    Lab Manual Generator
                  </h1>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEntryChoice(null);
                    setError(null);
                    setResult(null);
                  }}
                  className="shrink-0 text-sm font-medium text-ld-text2 transition-colors duration-200 hover:text-ld-text"
                >
                  ← Change number of practicals
                </button>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-ld-text2 md:text-base">
                Single practical — enter your details and generate a complete write-up.
              </p>
              <p className="mt-1 text-sm text-ld-text2">
                Fill in your details and click <span className="font-semibold text-ld-text">Generate</span>.
              </p>

              <div className="mt-6 grid gap-4">
                <label className="block">
                  <div className="mb-1 text-sm font-medium text-ld-text2">Subject name</div>
                  <input
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    className="input-ld"
                    type="text"
                    placeholder="e.g., Data Structures"
                  />
                </label>

                <label className="block">
                  <div className="mb-1 text-sm font-medium text-ld-text2">Practical number</div>
                  <input
                    value={practicalNumber}
                    onChange={(e) => setPracticalNumber(Number(e.target.value))}
                    className="input-ld"
                    type="number"
                    min={1}
                    step={1}
                  />
                </label>

                <label className="block">
                  <div className="mb-1 text-sm font-medium text-ld-text2">Aim of the practical</div>
                  <textarea
                    value={aim}
                    onChange={(e) => setAim(e.target.value)}
                    className="input-ld min-h-[110px] resize-y"
                    placeholder="Describe what you want to achieve in this practical..."
                  />
                </label>

                <div className="block">
                  <div className="mb-1 text-sm font-medium text-ld-text2">Programming language</div>
                  <GlassSelect
                    id="single-language"
                    ariaLabel="Programming language"
                    value={language}
                    onChange={(v) => setLanguage(v as GeminiLanguage)}
                    options={languageSelectOptions}
                  />
                </div>

                <button
                  type="button"
                  onClick={handleGenerate}
                  disabled={!canGenerate || loading}
                  className={`btn-ld-coral mt-2 w-full rounded-full${loading ? " animate-btn-pulse" : ""}`}
                >
                  {loading ? (
                    <span className="inline-flex items-center gap-3">
                      <span className="spinner-thin !border-t-[#0f1013]" />
                      Generating...
                    </span>
                  ) : (
                    "Generate"
                  )}
                </button>
              </div>

              {error && (
                <div className="panel-ld mt-5 p-4 text-sm text-ld-text">
                  <div className="font-semibold">Something went wrong</div>
                  <div className="mt-1 text-ld-text2">{error}</div>
                </div>
              )}
            </section>

            <section className="card-ld card-ld-static hover:!translate-y-0">
              <h2 className="text-lg font-semibold text-ld-text">Output</h2>
              <p className="mt-1 text-sm text-ld-text2">Generated results will appear here.</p>

              <div className="mt-6">
                {loading && !result ? (
                  <div className="flex items-center justify-center py-10">
                    <LoadingSpinner label="Generating your lab manual..." />
                  </div>
                ) : null}

                {result ? (
                  <div className="grid gap-4">
                    <ResultSections result={result} />

                    <DownloadPdfButton
                      subject={subject}
                      practicalNumber={practicalNumber}
                      result={result}
                      language={language}
                      className="!w-full"
                    />
                  </div>
                ) : null}

                {!loading && !result ? (
                  <div className="panel-ld mt-8 p-5">
                    <div className="text-sm font-semibold text-ld-accent">Tip</div>
                    <div className="mt-2 text-sm text-ld-text2">
                      Write a clear aim (one or two sentences). LabDraft will format the rest into
                      theory, algorithm, code, and expected output.
                    </div>
                  </div>
                ) : null}
              </div>
            </section>
          </div>
        ) : null}
      </div>
    </main>
  );
}
