"use client";

import SavePracticalControl from "@/components/SavePracticalControl";

import BrandingButton from "@/components/BrandingButton";
import CharCounter from "@/components/CharCounter";
import DownloadGeneralDocxButton from "@/components/DownloadGeneralDocxButton";
import DownloadGeneralPdfButton from "@/components/DownloadGeneralPdfButton";
import GenerationErrorPanel from "@/components/GenerationErrorPanel";
import GenerationProgress from "@/components/GenerationProgress";
import GeneralResultSections from "@/components/GeneralResultSections";
import GlassSelect from "@/components/GlassSelect";
import LabDecoration from "@/components/LabDecoration";
import ReferencePdfField from "@/components/ReferencePdfField";
import ConfigurationPanel from "@/components/ui/ConfigurationPanel";
import { GeneralLab as IconFlask } from "@/lib/icons";
import { useGenerationProgress, type GenerationPhase } from "@/hooks/useGenerationProgress";
import type { GeneralPracticalFormState } from "@/hooks/useGeneralPracticalForm";
import {
  GENERAL_CATEGORIES,
  getGeneralCategory,
  MAX_GENERAL_AIM_LENGTH,
  MAX_GENERAL_INSTRUCTIONS_LENGTH,
  MAX_GENERAL_TITLE_LENGTH
} from "@/lib/general-practical";

const CATEGORY_OPTIONS = GENERAL_CATEGORIES.map((c) => ({ value: c.id, label: c.label }));

export default function GeneralPracticalForm({
  form,
  onBack
}: {
  form: GeneralPracticalFormState;
  onBack: () => void;
}) {
  const {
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
    screenshots,
    autoScreenshots,
    setAutoScreenshots,
    attachScreenshot,
    autoAttachScreenshot,
    removeScreenshot,
    referenceProfile,
    setReferenceProfile
  } = form;

  const phase: GenerationPhase = loading ? "loading" : error ? "error" : result ? "success" : "idle";
  const { stages, showStages, elapsedSeconds } = useGenerationProgress(phase, "general-practical");
  const showFieldError = (field: keyof typeof fieldErrors) => submitAttempted && Boolean(fieldErrors[field]);

  const subjects = getGeneralCategory(category)?.subjects ?? [];
  const subjectOptions = subjects.map((s) => ({ value: s, label: s }));

  return (
    <div className="relative z-[1] mx-auto mt-6 max-w-4xl space-y-6 animate-labdraft-fade-up">
      <section className="card-ld card-ld-static hover:!translate-y-0">
        <LabDecoration className="pointer-events-none absolute -right-4 -top-2 hidden h-[190px] w-[230px] opacity-[0.16] sm:block" />
        <div className="relative flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="section-kicker">— GENERAL PRACTICAL</p>
            <h1 className="mt-2 flex items-center gap-2.5 text-4xl font-extrabold text-ld-text md:text-ldTitle">
              <span className="lab-mode-badge">
                <IconFlask className="h-5 w-5" />
              </span>
              General Practical Generator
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
          Non-programming subjects — pick a category and subject, enter your experiment title, and
          generate a complete write-up.
        </p>

        <div className="mt-6 grid min-w-0 grid-cols-[minmax(0,1fr)] gap-6">
          <div className="block">
            <div className="mb-1 text-sm font-medium text-ld-text2">General practical category</div>
            <GlassSelect
              id="general-category"
              ariaLabel="General practical category"
              value={category}
              onChange={setCategory}
              options={CATEGORY_OPTIONS}
            />
          </div>

          <div className="block">
            <div className="mb-1 text-sm font-medium text-ld-text2">Subject</div>
            <GlassSelect
              id="general-subject"
              ariaLabel="Subject"
              value={subject}
              onChange={setSubject}
              options={subjectOptions}
            />
            {showFieldError("subject") ? (
              <p className="mt-1 text-xs text-ld-accent">{fieldErrors.subject}</p>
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
              aria-describedby={showFieldError("practicalNumber") ? "general-practicalnumber-error" : undefined}
            />
            {showFieldError("practicalNumber") ? (
              <p id="general-practicalnumber-error" className="mt-1 text-xs text-ld-accent">
                {fieldErrors.practicalNumber}
              </p>
            ) : null}
          </label>

          <label className="block">
            <div className="mb-1 flex items-center justify-between">
              <span className="text-sm font-medium text-ld-text2">Practical / Experiment title</span>
              <CharCounter value={title} max={MAX_GENERAL_TITLE_LENGTH} />
            </div>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className={`input-ld${showFieldError("title") ? " input-ld-invalid" : ""}`}
              type="text"
              maxLength={MAX_GENERAL_TITLE_LENGTH}
              placeholder="e.g., To verify Ohm's Law using a voltmeter and ammeter"
              aria-invalid={showFieldError("title")}
              aria-describedby={showFieldError("title") ? "general-title-error" : undefined}
            />
            {showFieldError("title") ? (
              <p id="general-title-error" className="mt-1 text-xs text-ld-accent">
                {fieldErrors.title}
              </p>
            ) : null}
          </label>

          <label className="block">
            <div className="mb-1 flex items-center justify-between">
              <span className="text-sm font-medium text-ld-text2">
                Aim <span className="text-ld-muted">(optional)</span>
              </span>
              <CharCounter value={aim} max={MAX_GENERAL_AIM_LENGTH} />
            </div>
            <textarea
              value={aim}
              onChange={(e) => setAim(e.target.value)}
              className={`input-ld min-h-[160px] md:min-h-[180px] resize-y${showFieldError("aim") ? " input-ld-invalid" : ""}`}
              maxLength={MAX_GENERAL_AIM_LENGTH}
              placeholder="Leave blank to let LabDraft write a suitable aim from the title..."
              aria-invalid={showFieldError("aim")}
            />
            {showFieldError("aim") ? (
              <p className="mt-1 text-xs text-ld-accent">{fieldErrors.aim}</p>
            ) : null}
          </label>

          <ConfigurationPanel
            title="DOCUMENT SETTINGS & CONFIGURATION"
            subtitle="Instructions, branding, and reference material"
            groups={[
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

                    <label className="block">
                      <div className="mb-1 flex items-center justify-between">
                        <span className="text-sm font-medium text-ld-text2">
                          Additional instructions <span className="text-ld-muted">(optional)</span>
                        </span>
                        <CharCounter value={instructions} max={MAX_GENERAL_INSTRUCTIONS_LENGTH} />
                      </div>
                      <textarea
                        value={instructions}
                        onChange={(e) => setInstructions(e.target.value)}
                        className={`input-ld min-h-[90px] resize-y${showFieldError("instructions") ? " input-ld-invalid" : ""}`}
                        maxLength={MAX_GENERAL_INSTRUCTIONS_LENGTH}
                        placeholder="e.g., Include an observation table with 5 readings..."
                        aria-invalid={showFieldError("instructions")}
                      />
                      {showFieldError("instructions") ? (
                        <p className="mt-1 text-xs text-ld-accent">{fieldErrors.instructions}</p>
                      ) : null}
                    </label>

                    <div>
                      <ReferencePdfField
                        profile={referenceProfile}
                        onProfileChange={setReferenceProfile}
                      />
                      <p className="mt-2 text-xs text-ld-text2">Optional — upload a college PDF to match its branding and structure.</p>
                    </div>
                  </>
                )
              }
            ]}
          />

          <button
            type="button"
            onClick={handleGenerate}
            // Same contract as the programming form: never hard-disabled while
            // invalid — clicking while invalid is what reveals the field errors.
            disabled={loading || showStages}
            className={`btn-ld-coral mt-2 w-full rounded-full${loading || showStages ? " animate-btn-pulse" : ""}`}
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
            <GenerationProgress
              stages={stages}
              phase={phase === "success" ? "success" : "loading"}
              note={elapsedSeconds + "s elapsed"}
            />
          ) : null}

          {phase === "error" && error ? (
            <GenerationErrorPanel message={error} onRetry={handleGenerate} />
          ) : null}

          {result && !showStages ? (
            <div className="grid gap-4">
              <GeneralResultSections
                result={result}
                practicalNumber={practicalNumber}
                screenshots={screenshots}
                autoScreenshots={autoScreenshots}
                onToggleAutoScreenshots={setAutoScreenshots}
                onAttachScreenshot={attachScreenshot}
                onAutoFillScreenshot={autoAttachScreenshot}
                onRemoveScreenshot={removeScreenshot}
              />

              <SavePracticalControl items={[{
                result,
                labType: "general",
                title: form.saveContext?.title || title,
                subject: form.saveContext?.subject || subject,
                prompt: form.saveContext?.prompt || aim || title,
                metadata: form.saveContext?.metadata || {}
              }]} />
              <DownloadGeneralPdfButton
                subject={subject}
                practicalNumber={practicalNumber}
                title={title.trim()}
                result={result}
                screenshots={screenshots}
                referenceInstitution={referenceProfile?.branding.institutionName}
                className="!w-full"
              />
              <DownloadGeneralDocxButton
                subject={subject}
                practicalNumber={practicalNumber}
                title={title.trim()}
                result={result}
                screenshots={screenshots}
                referenceInstitution={referenceProfile?.branding.institutionName}
                className="!w-full"
              />
            </div>
          ) : null}

          {phase === "idle" ? (
            <div className="panel-ld mt-8 p-5">
              <div className="text-sm font-semibold text-ld-accent">Tip</div>
              <div className="mt-2 text-sm text-ld-text2">
                Enter a clear experiment title. LabDraft generates only the sections that fit your
                subject — theory, procedure, observations, results, viva questions and more.
              </div>
            </div>
          ) : null}
        </div>
      </section>
    </div>
  );
}
