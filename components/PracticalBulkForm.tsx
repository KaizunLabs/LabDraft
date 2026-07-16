"use client";

import BrandingButton from "@/components/BrandingButton";
import CharCounter from "@/components/CharCounter";
import GlassSelect from "@/components/GlassSelect";
import DownloadCombinedLabManualButton from "@/components/DownloadCombinedLabManualButton";
import DownloadDocxButton from "@/components/DownloadDocxButton";
import PracticalBulkOneByOneEditor from "@/components/PracticalBulkOneByOneEditor";
import PracticalBulkPasteEditor from "@/components/PracticalBulkPasteEditor";
import PracticalBulkUploadEditor from "@/components/PracticalBulkUploadEditor";
import SectionPicker from "@/components/SectionPicker";
import type { BulkPracticalGenerationState, BulkInputMethod } from "@/hooks/useBulkPracticalGeneration";
import type { PracticalLanguage } from "@/lib/ai-types";

const languages: PracticalLanguage[] = ["Python", "C", "C++", "Java", "HTML/CSS", "SQL", "Other"];
const languageSelectOptions = languages.map((l) => ({ value: l, label: l }));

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
  const {
    bulkSubject,
    setBulkSubject,
    bulkLanguage,
    setBulkLanguage,
    sections,
    setSections,
    bulkRows,
    pasteText,
    setPasteText,
    filePreview,
    fileName,
    fileParsing,
    bulkGenerating,
    bulkProgress,
    bulkError,
    bulkResults,
    failedItems,
    restoredDraft,
    handleGenerateAll,
    retryFailed,
    cancelBulk,
    addBulkRow,
    removeBulkRow,
    updateBulkRow,
    onFileChange,
    editParsedAimsInOneByOne
  } = bulk;

  function handleEditParsedAims() {
    editParsedAimsInOneByOne();
    onSwitchToOneByOne();
  }

  return (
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

      <div className="panel-ld flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="text-sm font-medium text-ld-text">Document branding</div>
          <p className="mt-0.5 text-xs text-ld-text2">
            Add your institution logo and roll no. — applied to every exported page.
          </p>
        </div>
        <BrandingButton className="sm:shrink-0" />
      </div>

      <section className="card-ld card-ld-static hover:!translate-y-0">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block sm:col-span-2">
            <div className="mb-1 flex items-center justify-between">
              <span className="text-sm font-medium text-ld-text2">Subject name</span>
              <CharCounter value={bulkSubject} max={100} />
            </div>
            <input
              value={bulkSubject}
              onChange={(e) => setBulkSubject(e.target.value)}
              className="input-ld"
              type="text"
              maxLength={100}
              placeholder="e.g., Data Structures"
            />
          </label>
          <div className="block sm:col-span-2">
            <div className="mb-1 text-sm font-medium text-ld-text2">Programming language</div>
            <GlassSelect
              id="bulk-language"
              ariaLabel="Programming language"
              value={bulkLanguage}
              onChange={(v) => setBulkLanguage(v as PracticalLanguage)}
              options={languageSelectOptions}
            />
          </div>
        </div>

        <div className="mt-4">
          <SectionPicker idPrefix="bulk" selected={sections} onChange={setSections} />
          <p className="mt-2 text-xs text-ld-text2">Applies to every practical in this batch.</p>
        </div>

        {bulkMethod === "onebyone" ? (
          <PracticalBulkOneByOneEditor
            bulkRows={bulkRows}
            onAddRow={addBulkRow}
            onRemoveRow={removeBulkRow}
            onUpdateRow={updateBulkRow}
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

        {bulkError ? (
          <div className="panel-ld mt-4 p-3 text-sm text-ld-text">{bulkError}</div>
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
            disabled={bulkGenerating || !bulkSubject.trim()}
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

      {bulkResults && bulkResults.length > 0 ? (
        <section className="card-ld hover:!translate-y-0">
          <h2 className="text-lg font-semibold text-ld-text">
            {failedItems.length > 0 ? "Partial lab manual ready" : "Your lab manual is ready"}
          </h2>
          <p className="mt-1 text-sm text-ld-text2">
            {bulkResults.length} practical{bulkResults.length !== 1 ? "s" : ""} generated in order.
            {restoredDraft ? " (Restored from your last session.)" : ""}
          </p>
          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
            <DownloadCombinedLabManualButton
              subject={bulkSubject}
              language={bulkLanguage}
              items={bulkResults}
            />
            <DownloadDocxButton
              variant="combined"
              subject={bulkSubject}
              language={bulkLanguage}
              items={bulkResults}
            />
          </div>
        </section>
      ) : null}
    </div>
  );
}
