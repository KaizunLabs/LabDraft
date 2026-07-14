"use client";

import type { ChangeEvent } from "react";

export default function PracticalBulkUploadEditor({
  fileName,
  fileParsing,
  filePreview,
  onFileChange,
  onEditParsedAims
}: {
  fileName: string | null;
  fileParsing: boolean;
  filePreview: { number: number; aim: string }[] | null;
  onFileChange: (file: File | null) => void;
  onEditParsedAims: () => void;
}) {
  function handleInputChange(e: ChangeEvent<HTMLInputElement>) {
    onFileChange(e.target.files?.[0] ?? null);
  }

  return (
    <div className="mt-6">
      <label className="block">
        <div className="mb-1 text-sm font-medium text-ld-text2">
          Upload syllabus or document (PDF, DOCX, PPTX, XLSX, CSV, RTF, Markdown, ODT, TXT)
        </div>
        <input
          type="file"
          accept=".pdf,.docx,.doc,.pptx,.ppt,.csv,.xlsx,.txt,.rtf,.md,.markdown,.odt"
          onChange={handleInputChange}
          disabled={fileParsing}
          className="block w-full text-sm text-ld-text2 file:mr-4 file:rounded-lg file:border-0 file:bg-ld-accent file:px-4 file:py-2 file:font-semibold file:text-ld-bg file:shadow-ldSoft file:transition-all file:duration-200 hover:file:brightness-110 hover:file:shadow-ldGlow disabled:cursor-not-allowed disabled:opacity-50"
        />
      </label>
      {fileName ? (
        <p className="mt-2 text-xs text-ld-text2">
          Selected: <span className="font-medium text-ld-text">{fileName}</span>
        </p>
      ) : null}
      {fileParsing ? (
        <div className="panel-ld mt-4 flex flex-col items-center justify-center py-6 gap-2">
          <div className="spinner-thin" />
          <span className="text-sm text-ld-text2">Reading and parsing aims from document...</span>
        </div>
      ) : null}
      {filePreview && filePreview.length > 0 && !fileParsing ? (
        <div className="panel-ld mt-4">
          <div className="flex items-center justify-between">
            <div className="text-sm font-semibold text-ld-text">
              Preview ({filePreview.length} practicals)
            </div>
            <button
              type="button"
              onClick={onEditParsedAims}
              className="text-xs font-semibold text-ld-secondary hover:underline"
            >
              Edit these aims →
            </button>
          </div>
          <ul className="mt-2 max-h-48 space-y-2 overflow-y-auto text-sm text-ld-text2">
            {filePreview.map((p) => (
              <li key={p.number} className="border-b border-ld-border pb-2 last:border-0">
                <span className="font-medium text-ld-secondary">#{p.number}</span>{" "}
                <span className="line-clamp-2 text-ld-text">{p.aim}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
