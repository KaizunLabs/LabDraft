export const LEGACY_GENERATED_RESULT_KEYS = [
  "labdraft_bulk_results_draft",
  "labdraft_bulk_general_results_draft"
] as const;

type JsonLike =
  | null
  | boolean
  | number
  | string
  | JsonLike[]
  | { [key: string]: JsonLike };

function normalizeContextValue(value: unknown): JsonLike {
  if (value === null || typeof value === "string" || typeof value === "boolean") {
    return value;
  }
  if (typeof value === "number") return Number.isFinite(value) ? value : String(value);
  if (Array.isArray(value)) return value.map(normalizeContextValue);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .filter(([, entry]) => entry !== undefined)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, entry]) => [key, normalizeContextValue(entry)])
    );
  }
  return String(value ?? "");
}

/** Stable identity for every input that defines generated output. */
export function generationResultFingerprint(context: unknown): string {
  return JSON.stringify(normalizeContextValue(context));
}

/** Completed AI output is session-only; remove drafts written by older builds. */
export function clearLegacyGeneratedResultDrafts(
  storage?: Pick<Storage, "removeItem">
): void {
  const target = storage ?? (typeof window !== "undefined" ? window.localStorage : null);
  if (!target) return;

  try {
    for (const key of LEGACY_GENERATED_RESULT_KEYS) target.removeItem(key);
  } catch {
    // Storage can be blocked by the browser. Session state still remains safe.
  }
}
