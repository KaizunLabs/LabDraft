"use client";

export default function PracticalBulkPasteEditor({
  pasteText,
  onChange
}: {
  pasteText: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="mt-6">
      <label className="block">
        <div className="mb-1 text-sm font-medium text-ld-text2">Paste all aims</div>
        <textarea
          value={pasteText}
          onChange={(e) => onChange(e.target.value)}
          rows={10}
          placeholder={`Practical 1: Write a program to...\nPractical 2: Write a program to...`}
          className="input-ld min-h-[260px] resize-y font-mono text-sm"
        />
      </label>
      <p className="mt-2 text-xs text-ld-muted">
        Aims are parsed automatically when you click Generate All.
      </p>
    </div>
  );
}
