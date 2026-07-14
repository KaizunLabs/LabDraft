/**
 * Sanitize a string for use in filenames — keeps only alphanumeric chars,
 * replaces everything else with underscores, trims leading/trailing underscores.
 */
export function sanitizeFilePart(input: string): string {
  return input.replace(/[^a-z0-9]+/gi, "_").replace(/^_+|_+$/g, "");
}

/**
 * Wraps user-provided text in XML-like delimiters to reduce prompt injection risk.
 * The AI model is instructed to treat content within these tags as data, not instructions.
 * Literal `<user_...>` / `</user_...>` sequences inside the value are neutralized so the
 * user cannot break out of the delimiter.
 */
export function wrapUserInput(label: string, value: string): string {
  const escaped = value.replace(/<(\/?)\s*user_/gi, "&lt;$1user_");
  return `<user_${label}>${escaped}</user_${label}>`;
}
