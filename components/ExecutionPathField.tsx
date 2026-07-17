"use client";

type Props = {
  enabled: boolean;
  onToggle: (next: boolean) => void;
  value: string;
  onChange: (next: string) => void;
  idPrefix?: string;
};

/**
 * "Show Execution Path" — an optional cosmetic line displayed immediately
 * before the program output (on-screen and in exports), styled like a
 * terminal/IDE working directory. Off by default; purely visual — it never
 * changes the generated code and isn't sent to the AI.
 */
export default function ExecutionPathField({
  enabled,
  onToggle,
  value,
  onChange,
  idPrefix = "exec-path"
}: Props) {
  const id = `${idPrefix}-toggle`;

  return (
    <div>
      <label
        htmlFor={id}
        className={`inline-flex cursor-pointer select-none items-center gap-2 rounded-lg border px-3 py-2 text-sm transition-colors ${
          enabled
            ? "border-ld-accent bg-ld-accent/10 text-ld-text"
            : "border-ld-border bg-ld-surface text-ld-text2 hover:border-ld-borderFocus"
        }`}
      >
        <input
          id={id}
          type="checkbox"
          checked={enabled}
          onChange={(e) => onToggle(e.target.checked)}
          className="h-4 w-4 accent-ld-accent"
        />
        Show Execution Path
      </label>

      {enabled ? (
        <label className="mt-3 block">
          <div className="mb-1 text-sm font-medium text-ld-text2">Execution path</div>
          <p className="mb-2 text-xs text-ld-text2">
            Shown above the program output, like a terminal/IDE working directory. Doesn&apos;t
            change the generated code.
          </p>
          <input
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className="input-ld font-mono text-sm"
            type="text"
            maxLength={200}
            placeholder="e.g., C:\Users\User\Documents\Java Programs\"
          />
        </label>
      ) : null}
    </div>
  );
}
