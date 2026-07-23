"use client";

type Props = {
  checked: boolean;
  onChange: (next: boolean) => void;
  idPrefix?: string;
};

/**
 * "Include Code & Output Screenshots" — the export-level switch shown beside
 * the PDF/DOCX download buttons. On by default. Turning it off removes every
 * generated figure from the document (and the on-screen slots), leaving the
 * Code and Output sections as plain text.
 *
 * Deliberately styled like ExecutionPathField's toggle so the two options
 * beside the download buttons read as one set rather than two unrelated
 * controls.
 */
export default function ScreenshotToggle({ checked, onChange, idPrefix = "include-screenshots" }: Props) {
  const id = `${idPrefix}-toggle`;

  return (
    <label
      htmlFor={id}
      className={`inline-flex cursor-pointer select-none items-center gap-2 rounded-lg border px-3 py-2 text-sm transition-colors ${
        checked
          ? "border-ld-accent bg-ld-accent/10 text-ld-text"
          : "border-ld-border bg-ld-surface text-ld-text2 hover:border-ld-borderFocus"
      }`}
    >
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-4 w-4 accent-ld-accent"
      />
      Include Code &amp; Output Screenshots
    </label>
  );
}
