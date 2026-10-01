"use client";

import SavePracticalControl from "@/components/SavePracticalControl";

import BrandingButton from "@/components/BrandingButton";
import CharCounter from "@/components/CharCounter";
import AdditionalInstructionsField from "@/components/AdditionalInstructionsField";
import EngineeringDecoration from "@/components/EngineeringDecoration";
import EnvironmentField from "@/components/EnvironmentField";
import ExecutionPathField from "@/components/ExecutionPathField";
import FluidTabs from "@/components/FluidTabs";
import LanguagePicker from "@/components/LanguagePicker";
import ReferencePdfField from "@/components/ReferencePdfField";
import BulkManualCompletionCard from "@/components/BulkManualCompletionCard";
import DownloadCombinedLabManualButton from "@/components/DownloadCombinedLabManualButton";
import { useEffect } from "react";
import DownloadDocxButton from "@/components/DownloadDocxButton";
import { ProgrammingLab as IconCodeBrackets } from "@/lib/icons";
import PracticalBulkOneByOneEditor from "@/components/PracticalBulkOneByOneEditor";
import PracticalBulkPasteEditor from "@/components/PracticalBulkPasteEditor";
import PracticalBulkUploadEditor from "@/components/PracticalBulkUploadEditor";
import ProgramInputsField from "@/components/ProgramInputsField";
import ResultSections from "@/components/ResultSections";
import ScreenshotToggle from "@/components/ScreenshotToggle";
import SectionPicker from "@/components/SectionPicker";
import SubjectPicker from "@/components/subjects/SubjectPicker";
import TechMultiSelect from "@/components/TechMultiSelect";
import ConfigurationPanel from "@/components/ui/ConfigurationPanel";
import { useCustomSubjects } from "@/hooks/useCustomSubjects";
import type { BulkPracticalGenerationState, BulkInputMethod } from "@/hooks/useBulkPracticalGeneration";
import { useElapsedSeconds } from "@/hooks/useElapsedSeconds";
import type { PracticalLanguage } from "@/lib/ai-types";
import { failedBulkManifestItems, type ManualSectionKey } from "@/lib/practicals/bulk-manifest";
import { bulkPanelHeading } from "@/lib/practicals/bulk-completion";
import { isCustomLanguageSelected } from "@/lib/language";
import { stripFigures } from "@/lib/screenshots";
import { MAX_STACK_SIZE, MIN_STACK_SIZE, TECHNOLOGIES } from "@/lib/technologies";


import SegmentedControl from "@/components/ui/SegmentedControl";

const GENERATION_MODE_OPTIONS = [
  { value: "single", label: "Single" },
  { value: "stack", label: "Stack" }
] as const;

const BULK_MODE_OPTIONS = [
  { value: "accurate", label: "Accurate" },
  { value: "fast", label: "Fast" }
] as const;

/** One line each, so the trade-off is legible at the point of choosing rather
 *  than buried in a tooltip. Deliberately concrete about the cost of each. */
const BULK_MODE_COPY: Record<(typeof BULK_MODE_OPTIONS)[number]["value"], string> = {
  accurate: "Consistent voice across every practical, but slower.",
  fast: "Quicker, but the writing voice may vary between practicals."
};

export default function PracticalBulkForm({
  bulkMethod,
  bulk,
  onStartOver,
  onChangeInputMethod,
  onSwitchToOneByOne
}: {
  bulkMethod: Exclude<BulkInputMethod, null>;
  bulk: BulkPracticalGenerationState;
  onStartOver: () => void;
  onChangeInputMethod: () => void;
  onSwitchToOneByOne: () => void;
}) {
  const { customSubjects, addSubject } = useCustomSubjects("programming");
  const {
    bulkSubject,
    setBulkSubject,
    selectBulkSubject,
    bulkLanguage,
    setBulkLanguage,
    bulkCustomLanguage,
    setBulkCustomLanguage,
    generationMode,
    setGenerationMode,
    stack,
    setStack,
    bulkMode,
    setBulkMode,
    autoRecover,
    setAutoRecover,
    programInputMode,
    setProgramInputMode,
    effectiveBulkLanguage,
    bulkEnvironment,
    setBulkEnvironment,
    bulkTerminalOs,
    setBulkTerminalOs,
    effectiveBulkEnvironment,
    screenshots,
    includeScreenshots,
    setIncludeScreenshots,
    autoScreenshots,
    setAutoScreenshots,
    figureRenderState,
    attachScreenshot,
    autoAttachScreenshot,
    removeScreenshot,
    sections,
    setSections,
    showExecutionPath,
    setShowExecutionPath,
    executionPath,
    setExecutionPath,
    additionalInstructions,
    setAdditionalInstructions,
    referenceProfile,
    setReferenceProfile,
    fieldErrors,
    submitAttempted,
    bulkRows,
    bulkPracticalsList,
    pasteText,
    setPasteText,
    filePreview,
    fileName,
    fileParsing,
    bulkGenerating,
    bulkProgress,
    bulkError,
    bulkResults,
    batchManifest,
    failedItems,
    bulkCompletion,
    handleGenerateAll,
    retryFailed,
    retryOne,
    completeManually,
    cancelBulk,
    addBulkRow,
    removeBulkRow,
    updateBulkRow,
    onFileChange,
    editParsedAimsInOneByOne
  } = bulk;

  useEffect(() => {
    if (effectiveBulkLanguage === "Not applicable") {
      if (sections.includes("code") || sections.includes("output")) {
        setSections(sections.filter((s) => s !== "code" && s !== "output"));
      }
    }
  }, [effectiveBulkLanguage, sections, setSections]);

  function handleEditParsedAims() {
    editParsedAimsInOneByOne();
    onSwitchToOneByOne();
  }

  // Resolved to undefined whenever the toggle is off or the field is blank,
  // so DownloadCombinedLabManualButton only needs to check "is this present".
  const activeExecutionPath = showExecutionPath && executionPath.trim() ? executionPath.trim() : undefined;

  // Preview and exports share one transformed list, so the on-screen review
  // matches the downloaded manual exactly.
  const exportItems = batchManifest.map((item) =>
    item.result && !includeScreenshots
      ? { ...item, result: stripFigures(item.result) }
      : item
  );
  const manualSections = ["aim", ...sections] as ManualSectionKey[];
  const resultPanelHeading = bulkPanelHeading(bulkCompletion, bulkGenerating);
  const elapsedSeconds = useElapsedSeconds(bulkGenerating);
  const recoveryItems = failedBulkManifestItems(batchManifest);
  const showFieldError = (field: keyof typeof fieldErrors) => submitAttempted && Boolean(fieldErrors[field]);

  return (
    <div className="space-y-6 animate-labdraft-fade-up">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="section-kicker">— BULK GENERATION</p>
          <h1 className="mt-2 flex items-center gap-2.5 text-4xl font-extrabold text-ld-text md:text-ldTitle">
            <span className="lab-mode-badge">
              <IconCodeBrackets className="h-5 w-5" />
            </span>
            Generate Your Lab Manual
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ld-text2 md:text-base">
            One subject and one language for all practicals. Then generate and download one PDF.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onStartOver}
            className="text-sm font-medium text-ld-text2 transition-colors duration-200 hover:text-ld-text"
          >
            ← Start over
          </button>
          <button
            type="button"
            onClick={onChangeInputMethod}
            className="text-sm font-medium text-ld-text2 transition-colors duration-200 hover:text-ld-text"
          >
            Change input method
          </button>
        </div>
      </div>

      <section className="card-ld card-ld-static hover:!translate-y-0">
        <EngineeringDecoration className="pointer-events-none absolute -right-4 -top-2 hidden h-[190px] w-[230px] opacity-[0.16] sm:block" />
        <div className="relative grid min-w-0 grid-cols-[minmax(0,1fr)] gap-6">
          <div className="block">
            <div className="mb-1 flex items-center justify-between">
              <label htmlFor="bulk-subject" className="text-sm font-medium text-ld-text2">
                Subject name
              </label>
              <CharCounter value={bulkSubject} max={100} />
            </div>
            <SubjectPicker
              labType="programming"
              inputId="bulk-subject"
              value={bulkSubject}
              onChange={setBulkSubject}
              onSelect={selectBulkSubject}
              customSubjects={customSubjects}
              onAdd={addSubject}
              invalid={showFieldError("subject")}
              describedBy={showFieldError("subject") ? "bulk-subject-error" : undefined}
            />
            {showFieldError("subject") ? (
              <p id="bulk-subject-error" className="mt-1 text-xs text-ld-accent">
                {fieldErrors.subject}
              </p>
            ) : null}
          </div>

          <div className="block">
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor={generationMode === "single" ? "bulk-language" : "bulk-stack"}
                className="text-sm font-medium text-ld-text2"
              >
                {generationMode === "single" ? "Programming language" : "Technology stack"}
              </label>
              <SegmentedControl
                value={generationMode}
                onChange={setGenerationMode}
                options={GENERATION_MODE_OPTIONS}
                ariaLabel="Generation mode"
              />
            </div>

            {generationMode === "single" ? (
              <LanguagePicker
                inputId="bulk-language"
                value={bulkLanguage}
                onChange={setBulkLanguage}
                customValue={bulkCustomLanguage}
                onCustomValueChange={setBulkCustomLanguage}
                invalid={showFieldError("language") || showFieldError("customLanguage")}
                describedBy={
                  showFieldError("language")
                    ? "bulk-language-error"
                    : showFieldError("customLanguage")
                      ? "bulk-customlanguage-error"
                      : undefined
                }
              />
            ) : (
              <TechMultiSelect
                id="bulk-stack"
                ariaLabel="Technology stack"
                value={stack}
                onChange={setStack}
                options={TECHNOLOGIES}
                min={MIN_STACK_SIZE}
                max={MAX_STACK_SIZE}
              />
            )}
            {generationMode === "single" && showFieldError("language") ? (
              <p id="bulk-language-error" className="mt-1 text-xs text-ld-accent">
                {fieldErrors.language}
              </p>
            ) : generationMode === "single" && showFieldError("customLanguage") ? (
              <p id="bulk-customlanguage-error" className="mt-1 text-xs text-ld-accent">
                {fieldErrors.customLanguage}
              </p>
            ) : generationMode === "stack" && showFieldError("stack") ? (
              <p className="mt-1 text-xs text-ld-accent">{fieldErrors.stack}</p>
            ) : null}
          </div>

          <div className="mt-2">
            {bulkMethod === "onebyone" ? (
              <PracticalBulkOneByOneEditor
                bulkRows={bulkRows}
                onAddRow={addBulkRow}
                onRemoveRow={removeBulkRow}
                onUpdateRow={updateBulkRow}
                highlightEmptyAims={submitAttempted && bulkPracticalsList.length === 0}
              />
            ) : null}

            {bulkMethod === "paste" ? (
              <PracticalBulkPasteEditor pasteText={pasteText} onChange={setPasteText} />
            ) : null}

            {bulkMethod === "upload" ? (
              <PracticalBulkUploadEditor
                fileName={fileName}
                fileParsing={fileParsing}
                filePreview={filePreview}
                onFileChange={onFileChange}
                onEditParsedAims={handleEditParsedAims}
              />
            ) : null}
          </div>

          <ConfigurationPanel
            title="BATCH CONFIGURATION"
            subtitle="Batch speed, environment, sections, and references (applies to all practicals)"
            groups={[
              {
                id: "environment",
                label: "Execution & Environment",
                children: (
                  <>

                    <div className="block">
                      <span className="tag-label mb-2 block">Generation Speed</span>
                      <FluidTabs
                        value={bulkMode}
                        onChange={setBulkMode}
                        options={BULK_MODE_OPTIONS}
                        ariaLabel="Generation speed"
                      />
                      <p className="mt-2 text-xs text-ld-text2">{BULK_MODE_COPY[bulkMode]}</p>
                    </div>

                    <label className="flex items-start gap-3 rounded-xl bg-ld-inset-bg p-4">
                      <input
                        type="checkbox"
                        checked={autoRecover}
                        onChange={(event) => setAutoRecover(event.target.checked)}
                        disabled={bulkGenerating}
                        className="mt-1 accent-ld-accent"
                      />
                      <span>
                        <span className="block text-sm font-medium text-ld-text">Automatic recovery</span>
                        <span className="mt-1 block text-xs text-ld-text2">
                          Retry short free-tier cooldowns for up to 4 minutes per practical. Invalid inputs are never retried.
                        </span>
                      </span>
                    </label>

                    <ProgramInputsField
                      idPrefix="bulk-program-inputs"
                      mode={programInputMode}
                      onModeChange={setProgramInputMode}
                      value=""
                      onChange={() => undefined}
                      compact
                    />

                    {effectiveBulkLanguage !== "Not applicable" ? (
                      <div className="block">
                        <EnvironmentField
                          value={bulkEnvironment}
                          onChange={setBulkEnvironment}
                          idPrefix="bulk-environment"
                          os={bulkTerminalOs}
                          onOsChange={setBulkTerminalOs}
                          language={effectiveBulkLanguage}
                          subject={bulkSubject}
                        />
                      </div>
                    ) : null}

                    <div className="block">
                      <ExecutionPathField
                        idPrefix="bulk-exec-path"
                        enabled={showExecutionPath}
                        onToggle={setShowExecutionPath}
                        value={executionPath}
                        onChange={setExecutionPath}
                      />
                    </div>
                  </>
                )
              },
              {
                id: "structure",
                label: "Structure",
                children: (
                  <div className="block">
                    <SectionPicker
                      idPrefix="bulk"
                      selected={sections}
                      onChange={setSections}
                      disabledSections={effectiveBulkLanguage === "Not applicable" ? ["code", "output"] : []}
                    />
                  </div>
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

                    <div className="block">
                      <AdditionalInstructionsField
                        idPrefix="bulk-instructions"
                        value={additionalInstructions}
                        onChange={setAdditionalInstructions}
                        error={showFieldError("instructions") ? fieldErrors.instructions : undefined}
                      />
                    </div>

                    <div className="block">
                      <ReferencePdfField
                        profile={referenceProfile}
                        onProfileChange={(p) => {
                          setReferenceProfile(p);
                          if (p?.visuals.terminalOs) setBulkTerminalOs(p.visuals.terminalOs);
                        }}
                      />
                    </div>
                  </>
                )
              }
            ]}
          />
        </div>

        {bulkError ? (
          <div className="panel-ld mt-4 p-3 text-sm text-ld-text">{bulkError}</div>
        ) : null}

        {bulkGenerating && bulkProgress ? (
          <div className="mt-6">
            <div className="mb-2 flex items-center justify-between gap-2 text-sm">
              <span className="font-medium text-ld-text2">
                {bulkProgress.phase === "waiting"
                  ? "Some practicals are waiting for free AI capacity before retrying..."
                  : bulkProgress.phase === "pausing"
                    ? `Generating practical ${bulkProgress.current} of ${bulkProgress.total}... (pausing briefly between requests)`
                    : `Generating practical ${bulkProgress.current} of ${bulkProgress.total}...`}{" "}
                <span className="font-normal">({elapsedSeconds}s elapsed)</span>
              </span>
              <span className="shrink-0 font-semibold text-ld-accent">
                {Math.round((Math.max(0, bulkProgress.current - 1) / bulkProgress.total) * 100)}%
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
          <span className="font-semibold text-ld-text">Tip:</span>{" "}
          {bulkMode === "fast"
            ? "Fast mode generates several practicals at once and paces itself to stay within free API limits."
            : "Bulk generation pauses briefly between practicals to stay within free API limits."}
        </div>

        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
          <button
            type="button"
            // Only disabled while generation is genuinely in progress — not
            // while the form is invalid, so clicking with an empty subject
            // still reveals the field highlight and message instead of
            // silently doing nothing.
            disabled={bulkGenerating}
            onClick={handleGenerateAll}
            className={`btn-ld-primary w-full sm:w-auto${bulkGenerating ? " animate-btn-pulse" : ""}`}
          >
            {bulkGenerating ? (
              <span className="inline-flex items-center gap-2">
                <span className="spinner-thin spinner-on-dark" />
                Generating...
              </span>
            ) : (
              "Generate All"
            )}
          </button>
          {bulkGenerating ? (
            <button
              type="button"
              onClick={cancelBulk}
              className="btn-ld-ghost w-full sm:w-auto"
            >
              Cancel
            </button>
          ) : null}
          {!bulkGenerating && failedItems.length > 0 ? (
            <button
              type="button"
              onClick={retryFailed}
              className="btn-ld-ghost w-full sm:w-auto"
            >
              Retry {failedItems.length} failed practical{failedItems.length !== 1 ? "s" : ""}
            </button>
          ) : null}
        </div>
      </section>

      {batchManifest.length > 0 ? (
        <section className="card-ld hover:!translate-y-0 animate-labdraft-fade-up">
          <h2 className="flex items-center gap-2 text-lg font-semibold text-ld-text">
            {bulkCompletion.complete ? (
              <svg width="20" height="20" viewBox="0 0 16 16" fill="none" aria-hidden className="shrink-0 text-ld-accent">
                <circle cx="8" cy="8" r="7" fill="rgb(var(--ld-accent) / 0.14)" />
                <path
                  d="M4.5 8.2L6.8 10.5L11.5 5.5"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            ) : null}
            {resultPanelHeading}
          </h2>
          <p className="mt-1 text-sm text-ld-text2">
            Requested {bulkCompletion.requested} · Generated {bulkCompletion.generated} · Manual {bulkCompletion.manual} · Failed {bulkCompletion.failed} · Pending {bulkCompletion.pending}
          </p>

          {recoveryItems.length > 0 ? (
            <div className="mt-4 space-y-3">
              {recoveryItems.map((item) => (
                <BulkManualCompletionCard
                  key={item.practicalNumber}
                  practicalNumber={item.practicalNumber}
                  originalTitleOrAim={item.originalTitleOrAim}
                  failureReason={item.failureReason}
                  sections={manualSections}
                  busy={bulkGenerating}
                  onRetry={retryOne}
                  onCompleteManually={completeManually}
                />
              ))}
            </div>
          ) : null}
          {bulkCompletion.manual > 0 ? (
            <p className="mt-3 text-xs text-ld-text2">
              Manual completion: practical{bulkCompletion.manual === 1 ? "" : "s"}{" "}
              {batchManifest.filter((item) => item.status === "manual").map((item) => item.practicalNumber).join(", ")}.
              {" "}Manually supplied output is not runtime verified.
            </p>
          ) : null}

          {exportItems.some((item) => item.result?.steps && item.result.steps.length > 0) ? (
            <div className="mt-4 space-y-2">
              {exportItems.map((item, index) =>
                item.result?.steps && item.result.steps.length > 0 ? (
                  // Composite key keeps details state stable even if imported
                  // numbering is corrected between generation attempts.
                  <details key={`${item.practicalNumber}-${index}`} className="panel-ld">
                    <summary className="cursor-pointer text-sm font-medium text-ld-text">
                      Practical {item.practicalNumber} — review Output & attach screenshots
                    </summary>
                    <div className="mt-3">
                      <ResultSections
                        result={item.result}
                        executionPath={activeExecutionPath}
                        practicalNumber={item.practicalNumber}
                        language={effectiveBulkLanguage}
                        environment={effectiveBulkEnvironment === "ide" ? "terminal" : effectiveBulkEnvironment}
                        terminalOs={bulkTerminalOs}
                        screenshots={screenshots}
                        onAttachScreenshot={attachScreenshot}
                        onRemoveScreenshot={removeScreenshot}
                        autoScreenshots={autoScreenshots}
                        onToggleAutoScreenshots={setAutoScreenshots}
                        onAutoFillScreenshot={autoAttachScreenshot}
                      />
                    </div>
                  </details>
                ) : null
              )}
            </div>
          ) : null}

          <div className="mt-4">
            <ScreenshotToggle checked={includeScreenshots} onChange={setIncludeScreenshots} />
          </div>

          <SavePracticalControl
            disabled={bulkGenerating}
            items={batchManifest.flatMap((item) =>
              item.result && (item.status === "generated" || item.status === "manual")
                ? [{
                    result: item.result,
                    labType: "programming" as const,
                    title: item.result.title || item.originalTitleOrAim,
                    subject: bulkSubject,
                    language: effectiveBulkLanguage,
                    prompt: item.originalTitleOrAim,
                    metadata: {
                      practicalNumber: item.practicalNumber,
                      environment: effectiveBulkEnvironment,
                      terminalOs: bulkTerminalOs,
                      sections: item.reservation.sections,
                      source: item.status
                    }
                  }]
                : []
            )}
          />
          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
            <DownloadCombinedLabManualButton
              subject={bulkSubject}
              language={effectiveBulkLanguage}
              items={exportItems}
              executionPath={activeExecutionPath}
              environment={effectiveBulkEnvironment}
              terminalOs={bulkTerminalOs}
              screenshots={screenshots}
              disabled={bulkGenerating || !figureRenderState.ready}
            />
            <DownloadDocxButton
              variant="combined"
              subject={bulkSubject}
              language={effectiveBulkLanguage}
              items={exportItems}
              environment={effectiveBulkEnvironment}
              terminalOs={bulkTerminalOs}
              screenshots={screenshots}
              executionPath={activeExecutionPath}
              disabled={bulkGenerating || !figureRenderState.ready}
            />
          </div>
          {!bulkGenerating && !bulkCompletion.complete ? (
            <p role="status" className="mt-2 text-xs text-ld-danger">
              Partial export keeps all {bulkCompletion.requested} practical numbers and titles. Failed items receive reserved pages for manual completion.
            </p>
          ) : null}
          {figureRenderState.rendering ? (
            <p className="mt-2 text-xs text-ld-text2">
              Preparing generated figures before export…
            </p>
          ) : figureRenderState.failedSlotKeys.length > 0 ? (
            <p className="mt-2 text-xs text-ld-text2">
              {figureRenderState.failedSlotKeys.length} figure
              {figureRenderState.failedSlotKeys.length === 1 ? "" : "s"} could not be rendered and
              will be omitted from the export.
            </p>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
