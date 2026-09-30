"use client";

import ResultSections from "@/components/ResultSections";
import GeneralResultSections from "@/components/GeneralResultSections";
import DownloadPdfButton from "@/components/DownloadPdfButton";
import DownloadDocxButton from "@/components/DownloadDocxButton";
import DownloadGeneralPdfButton from "@/components/DownloadGeneralPdfButton";
import DownloadGeneralDocxButton from "@/components/DownloadGeneralDocxButton";
import {
  PRACTICAL_ENVIRONMENTS,
  resolveEffectiveEnvironment,
  isTerminalOs,
  type PracticalEnvironment
} from "@/lib/ai-types";
import { savedProgrammingResult, savedGeneralResult } from "@/lib/practicals/saved-result";
import { BrandingProvider } from "@/components/BrandingContext";

type SavedPracticalResultProps = {
  raw: Record<string, unknown>;
  metadata: Record<string, unknown>;
  labType: string;
  subject: string;
  language: string;
  title: string;
};

export default function SavedPracticalResult(props: SavedPracticalResultProps) {
  return (
    <BrandingProvider>
      <SavedPracticalContent {...props} />
    </BrandingProvider>
  );
}

function SavedPracticalContent({ raw, metadata, labType, subject, language, title }: SavedPracticalResultProps) {
  const practicalNumber = Number.isInteger(metadata.practicalNumber) && Number(metadata.practicalNumber) > 0
    ? Number(metadata.practicalNumber) : 1;
  const env = typeof metadata.environment === "string"
    && (PRACTICAL_ENVIRONMENTS as readonly string[]).includes(metadata.environment)
    ? metadata.environment as PracticalEnvironment : "auto";
  const environment = resolveEffectiveEnvironment(env, language, subject);
  const terminalOs = isTerminalOs(metadata.terminalOs) ? metadata.terminalOs : "mac";
  if (labType === "general") {
    const result = savedGeneralResult(raw);
    return (
      <div className="space-y-3">
        <GeneralResultSections result={result} practicalNumber={practicalNumber} autoScreenshots={false} />
        <div className="flex flex-wrap gap-3">
          <DownloadGeneralPdfButton variant="single" subject={subject} practicalNumber={practicalNumber} title={title} result={result} />
          <DownloadGeneralDocxButton variant="single" subject={subject} practicalNumber={practicalNumber} title={title} result={result} />
        </div>
      </div>
    );
  }
  const result = savedProgrammingResult(raw);
  return (
    <div className="space-y-3">
      <p className="text-xs text-ld-text2">Saved snapshot. Viewing or exporting does not re-run the program.</p>
      <ResultSections result={result} practicalNumber={practicalNumber} language={language} environment={environment} terminalOs={terminalOs} autoScreenshots={false} />
      <div className="flex flex-wrap gap-3">
        <DownloadPdfButton subject={subject} practicalNumber={practicalNumber} result={result} language={language} environment={environment} terminalOs={terminalOs} />
        <DownloadDocxButton variant="single" subject={subject} practicalNumber={practicalNumber} result={result} language={language} environment={environment} terminalOs={terminalOs} />
      </div>
    </div>
  );
}
