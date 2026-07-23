/** Shared enabled/disabled styling for the toggle-chip pattern used by
 * ExecutionPathField, ProgramInputsField, and SectionPicker. */
export function toggleChipClass(enabled: boolean) {
  return `inline-flex cursor-pointer select-none items-center gap-2 rounded-lg border px-3 py-2 text-sm transition-colors ${
    enabled
      ? "border-ld-accent bg-ld-accent/10 text-ld-text"
      : "border-ld-border bg-ld-surface text-ld-text2 hover:border-ld-borderFocus"
  }`;
}
