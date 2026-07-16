"use client";

import BrandingButton from "@/components/BrandingButton";
import CharCounter from "@/components/CharCounter";
import DownloadPdfButton from "@/components/DownloadPdfButton";
import DownloadDocxButton from "@/components/DownloadDocxButton";
import GlassSelect from "@/components/GlassSelect";
import LoadingSpinner from "@/components/LoadingSpinner";
import ResultSections from "@/components/ResultSections";
import SectionPicker from "@/components/SectionPicker";
import type { SinglePracticalFormState } from "@/hooks/useSinglePracticalForm";
import type { PracticalLanguage } from "@/lib/ai-types";

const languages: PracticalLanguage[] = ["Python", "C", "C++", "Java", "HTML/CSS", "SQL", "Other"];
const languageSelectOptions = languages.map((l) => ({ value: l, label: l }));

export default function PracticalSingleForm({
  form,
  onBack
}: {
  form: SinglePracticalFormState;
  onBack: () => void;
}) {
  const {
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
    handleGenerate
  } = form;

  return (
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
            onClick={onBack}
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

        <div className="panel-ld mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="text-sm font-medium text-ld-text">Document branding</div>
            <p className="mt-0.5 text-xs text-ld-text2">
              Add your institution logo and roll no. — applied to every exported page.
            </p>
          </div>
          <BrandingButton className="sm:shrink-0" />
        </div>

        <div className="mt-6 grid gap-4">
          <label className="block">
            <div className="mb-1 flex items-center justify-between">
              <span className="text-sm font-medium text-ld-text2">Subject name</span>
              <CharCounter value={subject} max={100} />
            </div>
            <input
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="input-ld"
              type="text"
              maxLength={100}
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
            <div className="mb-1 flex items-center justify-between">
              <span className="text-sm font-medium text-ld-text2">Aim of the practical</span>
              <CharCounter value={aim} max={500} />
            </div>
            <textarea
              value={aim}
              onChange={(e) => setAim(e.target.value)}
              className="input-ld min-h-[110px] resize-y"
              maxLength={500}
              placeholder="Describe what you want to achieve in this practical..."
            />
          </label>

          <div className="block">
            <div className="mb-1 text-sm font-medium text-ld-text2">Programming language</div>
            <GlassSelect
              id="single-language"
              ariaLabel="Programming language"
              value={language}
              onChange={(v) => setLanguage(v as PracticalLanguage)}
              options={languageSelectOptions}
            />
          </div>

          <SectionPicker idPrefix="single" selected={sections} onChange={setSections} />

          <button
            type="button"
            onClick={handleGenerate}
            disabled={!canGenerate || loading}
            className={`btn-ld-coral mt-2 w-full rounded-full${loading ? " animate-btn-pulse" : ""}`}
          >
            {loading ? (
              <span className="inline-flex items-center gap-3">
                <span className="spinner-thin spinner-on-dark" />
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
              <DownloadDocxButton
                variant="single"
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
  );
}
