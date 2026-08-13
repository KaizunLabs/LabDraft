"use client";

import { useState } from "react";
import ReferencePdfField from "@/components/ReferencePdfField";
import type { ReferenceProfile } from "@/lib/reference-profile";
import AdditionalInstructionsField from "@/components/AdditionalInstructionsField";
import BrandingButton from "@/components/BrandingButton";
import CharCounter from "@/components/CharCounter";
import DownloadPdfButton from "@/components/DownloadPdfButton";
import DownloadDocxButton from "@/components/DownloadDocxButton";
import EngineeringDecoration from "@/components/EngineeringDecoration";
import EnvironmentField from "@/components/EnvironmentField";
import { useEffect } from "react";
import ExecutionPathField from "@/components/ExecutionPathField";
import FluidTabs from "@/components/FluidTabs";
import GenerationErrorPanel from "@/components/GenerationErrorPanel";
import GenerationProgress from "@/components/GenerationProgress";
import GlassSelect from "@/components/GlassSelect";
import { ProgrammingLab as IconCodeBrackets } from "@/lib/icons";
import ProgramInputsField from "@/components/ProgramInputsField";
import ResultSections from "@/components/ResultSections";
import ScreenshotToggle from "@/components/ScreenshotToggle";
import SectionPicker from "@/components/SectionPicker";
import SubjectPicker from "@/components/subjects/SubjectPicker";
import TechMultiSelect from "@/components/TechMultiSelect";
import ConfigurationPanel from "@/components/ui/ConfigurationPanel";
import { useCustomSubjects } from "@/hooks/useCustomSubjects";
import { useGenerationProgress, type GenerationPhase } from "@/hooks/useGenerationProgress";
import type { SinglePracticalFormState } from "@/hooks/useSinglePracticalForm";
import type { PracticalLanguage } from "@/lib/ai-types";
import { isCustomLanguageSelected } from "@/lib/language";
import { stripFigures } from "@/lib/screenshots";
import { MAX_STACK_SIZE, MIN_STACK_SIZE, TECHNOLOGIES } from "@/lib/technologies";

const languages: PracticalLanguage[] = ["Python", "C", "C++", "Java", "HTML/CSS", "SQL", "Other"];
const languageSelectOptions = languages.map((l) => ({ value: l, label: l }));

const GENERATION_MODE_OPTIONS = [
  { value: "single", label: "Single Technology" },
  { value: "stack", label: "Technology Stack" }
] as const;

export default function PracticalSingleForm({
  form,
  onBack
}: {
  form: SinglePracticalFormState;
  onBack: () => void;
}) {
  const { customSubjects, addSubject } = useCustomSubjects("programming");
  const {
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
    generationMode,
    setGenerationMode,
    stack,
    setStack,
    effectiveLanguage,
    environment,
    terminalOs,
    setTerminalOs,
    setEnvironment,
    effectiveEnvironment,
    screenshots,
    includeScreenshots,
    setIncludeScreenshots,
    autoScreenshots,
    setAutoScreenshots,
    attachScreenshot,
    autoAttachScreenshot,
    removeScreenshot,
    showProgramInputs,
    setShowProgramInputs,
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
    canGenerate,
    fieldErrors,
    submitAttempted,
    handleGenerate
  } = form;

  useEffect(() => {
    if (effectiveLanguage === "Not applicable") {
      if (sections.includes("code") || sections.includes("output")) {
        setSections(sections.filter((s) => s !== "code" && s !== "output"));
      }
    }
  }, [effectiveLanguage, sections, setSections]);

  const [referenceProfile, setReferenceProfile] = useState<ReferenceProfile | null>(null);

  // Resolved to undefined whenever the toggle is off or the field is blank,
  // so downstream consumers (ResultSections, the PDF builder) only ever need
  // to check "is this present" — never re-check the toggle themselves.
  const activeExecutionPath = showExecutionPath && executionPath.trim() ? executionPath.trim() : undefined;

  // One transformed result feeds the preview and both exports, so what the
  // student sees on screen is exactly what the document contains.
  const exportResult = result ? (includeScreenshots ? result : stripFigures(result)) : null;

  const phase: GenerationPhase = loading ? "loading" : error ? "error" : result ? "success" : "idle";
  const { stages, showStages } = useGenerationProgress(phase, "programming-lab");
  const showFieldError = (field: keyof typeof fieldErrors) => submitAttempted && Boolean(fieldErrors[field]);

  return (
    <div className="relative z-[1] mx-auto mt-6 max-w-4xl space-y-6 animate-labdraft-fade-up">
      <section className="card-ld card-ld-static overflow-hidden hover:!translate-y-0">
        <EngineeringDecoration className="pointer-events-none absolute -right-4 -top-2 hidden h-[190px] w-[230px] opacity-[0.16] sm:block" />
        <div className="relative flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="section-kicker">— SINGLE PRACTICAL</p>
            <h1 className="mt-2 flex items-center gap-2.5 text-4xl font-extrabold text-ld-text md:text-ldTitle">
              <span className="lab-mode-badge">
                <IconCodeBrackets className="h-5 w-5" />
              </span>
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

        <div className="mt-6 grid gap-6">
          <div className="block">
            <div className="mb-1 flex items-center justify-between">
              <label htmlFor="single-subject" className="text-sm font-medium text-ld-text2">
                Subject name
              </label>
              <CharCounter value={subject} max={100} />
            </div>
            <SubjectPicker
              labType="programming"
              inputId="single-subject"
              value={subject}
              onChange={setSubject}
              customSubjects={customSubjects}
              onAdd={addSubject}
              invalid={showFieldError("subject")}
              describedBy={showFieldError("subject") ? "single-subject-error" : undefined}
            />
            {showFieldError("subject") ? (
              <p id="single-subject-error" className="mt-1 text-xs text-ld-accent">
                {fieldErrors.subject}
              </p>
            ) : null}
          </div>

          <label className="block">
            <div className="mb-1 text-sm font-medium text-ld-text2">Practical number</div>
            <input
              value={practicalNumber}
              onChange={(e) => setPracticalNumber(Number(e.target.value))}
              className={`input-ld${showFieldError("practicalNumber") ? " input-ld-invalid" : ""}`}
              type="number"
              min={1}
              step={1}
              aria-invalid={showFieldError("practicalNumber")}
              aria-describedby={showFieldError("practicalNumber") ? "single-practicalnumber-error" : undefined}
            />
            {showFieldError("practicalNumber") ? (
              <p id="single-practicalnumber-error" className="mt-1 text-xs text-ld-accent">
                {fieldErrors.practicalNumber}
              </p>
            ) : null}
          </label>

          <label className="block">
            <div className="mb-1 flex items-center justify-between">
              <span className="text-sm font-medium text-ld-text2">Aim of the practical</span>
              <CharCounter value={aim} max={500} />
            </div>
            <textarea
              value={aim}
              onChange={(e) => setAim(e.target.value)}
              className={`input-ld min-h-[160px] md:min-h-[180px] resize-y${showFieldError("aim") ? " input-ld-invalid" : ""}`}
              maxLength={500}
              placeholder="Describe what you want to achieve in this practical..."
              aria-invalid={showFieldError("aim")}
              aria-describedby={showFieldError("aim") ? "single-aim-error" : undefined}
            />
            {showFieldError("aim") ? (
              <p id="single-aim-error" className="mt-1 text-xs text-ld-accent">
                {fieldErrors.aim}
              </p>
            ) : null}
          </label>

          <ConfigurationPanel
            title="CONFIGURATION"
            subtitle="Advanced generation settings"
            groups={[
              {
                id: "environment",
                label: "Language & Execution",
                children: (
                  <>
                    <div className="block">
                      <span className="tag-label mb-2 block">Generation Mode</span>
                      <FluidTabs
                        value={generationMode}
                        onChange={setGenerationMode}
                        options={GENERATION_MODE_OPTIONS}
                        ariaLabel="Generation mode"
                      />
                    </div>

                    {generationMode === "single" ? (
                      <div className="block">
                        <div className="mb-1 text-sm font-medium text-ld-text2">Programming language</div>
                        <GlassSelect
                          id="single-language"
                          ariaLabel="Programming language"
                          value={language}
                          onChange={(v) => setLanguage(v as PracticalLanguage)}
                          options={languageSelectOptions}
                        />
                        {showFieldError("language") ? (
                          <p className="mt-1 text-xs text-ld-accent">{fieldErrors.language}</p>
                        ) : null}
                      </div>
                    ) : (
                      <div className="block">
                        <div className="mb-1 text-sm font-medium text-ld-text2">Technology Stack</div>
                        <TechMultiSelect
                          id="single-stack"
                          ariaLabel="Technology stack"
                          value={stack}
                          onChange={setStack}
                          options={TECHNOLOGIES}
                          min={MIN_STACK_SIZE}
                          max={MAX_STACK_SIZE}
                        />
                        {showFieldError("stack") ? (
                          <p className="mt-1 text-xs text-ld-accent">{fieldErrors.stack}</p>
                        ) : null}
                      </div>
                    )}

                    {generationMode === "single" && isCustomLanguageSelected(language) ? (
                      <label className="block">
                        <div className="mb-1 flex items-center justify-between">
                          <span className="text-sm font-medium text-ld-text2">Programming Language</span>
                          <CharCounter value={customLanguage} max={50} />
                        </div>
                        <input
                          value={customLanguage}
                          onChange={(e) => setCustomLanguage(e.target.value)}
                          className={`input-ld${showFieldError("customLanguage") ? " input-ld-invalid" : ""}`}
                          type="text"
                          maxLength={50}
                          placeholder="e.g., Rust, Kotlin, Go..."
                          aria-invalid={showFieldError("customLanguage")}
                          aria-describedby={showFieldError("customLanguage") ? "single-customlanguage-error" : undefined}
                        />
                        {showFieldError("customLanguage") ? (
                          <p id="single-customlanguage-error" className="mt-1 text-xs text-ld-accent">
                            {fieldErrors.customLanguage}
                          </p>
                        ) : null}
                      </label>
                    ) : null}

                    {effectiveLanguage !== "Not applicable" ? (
                      <EnvironmentField
                        value={environment}
                        onChange={setEnvironment}
                        idPrefix="single-environment"
                        os={terminalOs}
                        onOsChange={setTerminalOs}
                        language={effectiveLanguage}
                        subject={subject}
                      />
                    ) : null}

                    <ExecutionPathField
                      idPrefix="single-exec-path"
                      enabled={showExecutionPath}
                      onToggle={setShowExecutionPath}
                      value={executionPath}
                      onChange={setExecutionPath}
                    />

                    <ProgramInputsField
                      idPrefix="single-program-inputs"
                      enabled={showProgramInputs}
                      onToggle={setShowProgramInputs}
                      value={programInputs}
                      onChange={setProgramInputs}
                    />
                  </>
                )
              },
              {
                id: "structure",
                label: "Structure",
                children: (
                  <SectionPicker
                    idPrefix="single"
                    selected={sections}
                    onChange={setSections}
                    disabledSections={effectiveLanguage === "Not applicable" ? ["code", "output"] : []}
                  />
                )
              },
              {
                id: "formatting",
                label: "Formatting & References",
                children: (
                  <>
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-xl bg-ld-inset-bg p-4">
                      <div>
                        <div className="text-sm font-medium text-ld-text">Document branding</div>
                        <p className="mt-0.5 text-xs text-ld-text2">
                          Add your institution logo and roll no. — applied to every exported page.
                        </p>
                      </div>
                      <BrandingButton className="sm:shrink-0" />
                    </div>

                    <AdditionalInstructionsField
                      idPrefix="single-instructions"
                      value={additionalInstructions}
                      onChange={setAdditionalInstructions}
                      error={showFieldError("instructions") ? fieldErrors.instructions : undefined}
                    />

                    <ReferencePdfField
                      profile={referenceProfile}
                      onProfileChange={(p) => {
                        setReferenceProfile(p ?? null);
                        if (p?.visuals.terminalOs) setTerminalOs(p.visuals.terminalOs);
                      }}
                    />
                  </>
                )
              }
            ]}
          />

          <button
            type="button"
            onClick={(e) => handleGenerate(e, referenceProfile ?? undefined)}
            disabled={loading || showStages}
            className={`btn-ld-coral w-full rounded-full${loading || showStages ? " animate-btn-pulse" : ""}`}
          >
            {loading || showStages ? (
              <span className="inline-flex items-center gap-3">
                <span className="spinner-thin spinner-on-dark" />
                Generating...
              </span>
            ) : (
              "Generate"
            )}
          </button>
        </div>

        {submitAttempted && !canGenerate ? (
          <p className="mt-3 text-sm text-ld-accent" role="alert">
            Please fix the highlighted fields before generating.
          </p>
        ) : null}
      </section>

      {/* `min-w-0` so this outer card cannot be stretched by a wide result
          card inside it — same grid-item minimum-size rule as the section
          cards themselves. */}
      <section className="card-ld card-ld-static hover:!translate-y-0 min-w-0">
        <h2 className="text-lg font-semibold text-ld-text">Output</h2>
        <p className="mt-1 text-sm text-ld-text2">Generated results will appear here.</p>

        <div className="mt-6">
          {showStages ? (
            <GenerationProgress stages={stages} phase={phase === "success" ? "success" : "loading"} />
          ) : null}

          {phase === "error" && error ? (
            <GenerationErrorPanel message={error} onRetry={() => handleGenerate(undefined, referenceProfile ?? undefined)} />
          ) : null}

          {result && exportResult && !showStages ? (
            <div className="grid gap-4">
              <ResultSections
                result={exportResult}
                executionPath={activeExecutionPath}
                practicalNumber={practicalNumber}
                language={effectiveLanguage}
                environment={effectiveEnvironment === "kali" ? "kali" : "linux"}
                terminalOs={terminalOs}
                screenshots={screenshots}
                onAttachScreenshot={attachScreenshot}
                onRemoveScreenshot={removeScreenshot}
                autoScreenshots={autoScreenshots}
                onToggleAutoScreenshots={setAutoScreenshots}
                onAutoFillScreenshot={autoAttachScreenshot}
              />

              <ScreenshotToggle checked={includeScreenshots} onChange={setIncludeScreenshots} />

              <DownloadPdfButton
                subject={subject}
                practicalNumber={practicalNumber}
                result={exportResult}
                language={effectiveLanguage}
                executionPath={activeExecutionPath}
                environment={effectiveEnvironment}
                screenshots={screenshots}
                className="!w-full"
              />
              <DownloadDocxButton
                variant="single"
                subject={subject}
                practicalNumber={practicalNumber}
                result={exportResult}
                language={effectiveLanguage}
                environment={effectiveEnvironment}
                screenshots={screenshots}
                className="!w-full"
              />
            </div>
          ) : null}

          {phase === "idle" ? (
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
