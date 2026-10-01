"use client";

import SavePracticalControl from "@/components/SavePracticalControl";

import AdditionalInstructionsField from "@/components/AdditionalInstructionsField";
import BrandingButton from "@/components/BrandingButton";
import DownloadGeneralDocxButton from "@/components/DownloadGeneralDocxButton";
import DownloadGeneralPdfButton from "@/components/DownloadGeneralPdfButton";
import BulkManualCompletionCard from "@/components/BulkManualCompletionCard";
import GlassSelect from "@/components/GlassSelect";
import LabDecoration from "@/components/LabDecoration";
import ReferencePdfField from "@/components/ReferencePdfField";
import ConfigurationPanel from "@/components/ui/ConfigurationPanel";
import { GeneralLab as IconFlask } from "@/lib/icons";
import PracticalBulkOneByOneEditor from "@/components/PracticalBulkOneByOneEditor";
import { MAX_GENERAL_TITLE_LENGTH } from "@/lib/general-practical";
import PracticalBulkPasteEditor from "@/components/PracticalBulkPasteEditor";
import PracticalBulkUploadEditor from "@/components/PracticalBulkUploadEditor";
import type { BulkGeneralPracticalGenerationState } from "@/hooks/useBulkGeneralPracticalGeneration";
import { useElapsedSeconds } from "@/hooks/useElapsedSeconds";
import type { BulkInputMethod } from "@/hooks/useBulkPracticalGeneration";
import { GENERAL_CATEGORIES, getGeneralCategory } from "@/lib/general-practical";
import { failedBulkManifestItems, type ManualSectionKey } from "@/lib/practicals/bulk-manifest";
import { bulkPanelHeading } from "@/lib/practicals/bulk-completion";

const CATEGORY_OPTIONS = GENERAL_CATEGORIES.map((c) => ({ value: c.id, label: c.label }));
const GENERAL_MANUAL_SECTIONS: readonly ManualSectionKey[] = [
  "aim",
  "theory",
  "algorithm",
  "code",
  "output",
  "conclusion"
];

/** General Practical Lab counterpart of PracticalBulkForm.tsx — same layout
 *  and input-method sub-components, category+subject in place of
 *  subject+language. */
export default function GeneralBulkForm({
  bulkMethod,
  bulk,
  onStartOver,
  onChangeInputMethod,
  onSwitchToOneByOne
}: {
  bulkMethod: Exclude<BulkInputMethod, null>;
  bulk: BulkGeneralPracticalGenerationState;
  onStartOver: () => void;
  onChangeInputMethod: () => void;
  onSwitchToOneByOne: () => void;
}) {
  const {
    bulkCategory,
    setBulkCategory,
    bulkSubject,
    setBulkSubject,
    additionalInstructions,
    setAdditionalInstructions,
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
    editParsedAimsInOneByOne,
    referenceProfile,
    setReferenceProfile,
    screenshots,
    figureRenderState
  } = bulk;

  function handleEditParsedAims() {
    editParsedAimsInOneByOne();
    onSwitchToOneByOne();
  }

  const showFieldError = (field: keyof typeof fieldErrors) => submitAttempted && Boolean(fieldErrors[field]);
  const subjects = getGeneralCategory(bulkCategory)?.subjects ?? [];
  const subjectOptions = subjects.map((s) => ({ value: s, label: s }));
  const categoryLabel = getGeneralCategory(bulkCategory)?.label ?? bulkCategory;
  const resultPanelHeading = bulkPanelHeading(bulkCompletion, bulkGenerating);
  const elapsedSeconds = useElapsedSeconds(bulkGenerating);
  const recoveryItems = failedBulkManifestItems(batchManifest);

  return (
    <div className="space-y-6 animate-labdraft-fade-up">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="section-kicker">— BULK GENERATION</p>
          <h1 className="mt-2 flex items-center gap-2.5 text-4xl font-extrabold text-ld-text md:text-ldTitle">
            <span className="lab-mode-badge">
              <IconFlask className="h-5 w-5" />
            </span>
            Generate Your General Lab Manual
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ld-text2 md:text-base">
            One category and subject for all practicals. Then generate and download one combined manual.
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
        <LabDecoration className="pointer-events-none absolute -right-4 -top-2 hidden h-[190px] w-[230px] opacity-[0.16] sm:block" />
        <div className="relative grid min-w-0 grid-cols-[minmax(0,1fr)] gap-6">
          <div className="block">
            <div className="mb-1 text-sm font-medium text-ld-text2">General practical category</div>
            <GlassSelect
              id="bulk-general-category"
              ariaLabel="General practical category"
              value={bulkCategory}
              onChange={setBulkCategory}
              options={CATEGORY_OPTIONS}
            />
            {showFieldError("category") ? (
              <p className="mt-1 text-xs text-ld-accent">{fieldErrors.category}</p>
            ) : null}
          </div>

          <div className="block">
            <div className="mb-1 text-sm font-medium text-ld-text2">Subject</div>
            <GlassSelect
              id="bulk-general-subject"
              ariaLabel="Subject"
              value={bulkSubject}
              onChange={setBulkSubject}
              options={subjectOptions}
            />
            {showFieldError("subject") ? (
              <p className="mt-1 text-xs text-ld-accent">{fieldErrors.subject}</p>
            ) : null}
          </div>

          <div className="mt-2">
            {bulkMethod === "onebyone" ? (
              <PracticalBulkOneByOneEditor
                maxAimLength={MAX_GENERAL_TITLE_LENGTH}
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
            subtitle="Instructions, branding, and reference material (applies to all practicals)"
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

                    <div className="block">
                      <AdditionalInstructionsField
                        idPrefix="bulk-general-instructions"
                        value={additionalInstructions}
                        onChange={setAdditionalInstructions}
                        error={showFieldError("instructions") ? fieldErrors.instructions : undefined}
                      />
                    </div>

                    <div className="block">
                      <ReferencePdfField
                        profile={referenceProfile}
                        onProfileChange={(p) => setReferenceProfile(p ?? null)}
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
                {bulkProgress.phase === "pausing"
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
          <span className="font-semibold text-ld-text">Tip:</span> Bulk generation pauses
          briefly between practicals to stay within free API limits.
        </div>

        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
          <button
            type="button"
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
            <button type="button" onClick={cancelBulk} className="btn-ld-ghost w-full sm:w-auto">
              Cancel
            </button>
          ) : null}
          {!bulkGenerating && failedItems.length > 0 ? (
            <button type="button" onClick={retryFailed} className="btn-ld-ghost w-full sm:w-auto">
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
                  sections={GENERAL_MANUAL_SECTIONS}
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
          <SavePracticalControl
            disabled={bulkGenerating}
            items={batchManifest.flatMap((item) =>
              item.result && (item.status === "generated" || item.status === "manual")
                ? [{
                    result: item.result,
                    labType: "general" as const,
                    title: item.originalTitleOrAim,
                    subject: bulkSubject,
                    prompt: item.originalTitleOrAim,
                    metadata: { practicalNumber: item.practicalNumber, category: bulkCategory, source: item.status }
                  }]
                : []
            )}
          />
          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
            <DownloadGeneralPdfButton
              variant="combined"
              subject={bulkSubject}
              categoryLabel={categoryLabel}
              items={batchManifest}
              screenshots={screenshots}
              disabled={bulkGenerating || !figureRenderState.ready}
            />
            <DownloadGeneralDocxButton
              variant="combined"
              subject={bulkSubject}
              categoryLabel={categoryLabel}
              items={batchManifest}
              screenshots={screenshots}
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
