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
  // Neutralize tag-breakout attempts: escape any sequence that could close or
  // open a <user_*> delimiter, plus common XML/prompt-injection patterns like
  // </system>, <|...|>, and similar meta-tokens.
  const escaped = value
    .replace(/<(\/?)\s*user_/gi, "&lt;$1user_")
    .replace(/<(\/?)\s*(system|assistant|human|instruction|prompt|tool)/gi, "&lt;$1$2")
    .replace(/<\|/g, "&lt;|")
    .replace(/\|>/g, "|&gt;");
  return `<user_${label}>${escaped}</user_${label}>`;
}

/**
 * Splits a "Program Inputs" textarea value into the ordered list of values a
 * program's input() / Scanner calls would consume — one per line, blank
 * lines dropped. Shared by /api/code-studio (simulate mode) and
 * /api/generate (Lab Manual's optional Program Inputs), so both build the
 * same "user inputs in order" guidance from the same raw text.
 */
export function parseProgramInputLines(raw: string | undefined): string[] {
  if (!raw?.trim()) return [];
  return raw
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter((l) => l.length > 0);
}

/**
 * Combines a caller-supplied AbortSignal with a timeout, so a fetch can be
 * cancelled either by the caller (e.g. a Cancel button) or by a hung
 * response, whichever happens first. Implemented by hand rather than with
 * `AbortSignal.any` so it doesn't depend on that method's availability.
 */
export function withTimeout(signal: AbortSignal, ms: number): AbortSignal {
  const controller = new AbortController();
  if (signal.aborted) {
    controller.abort(signal.reason);
  } else {
    signal.addEventListener("abort", () => controller.abort(signal.reason), { once: true });
  }
  const timer = setTimeout(() => controller.abort(new DOMException("Timeout", "AbortError")), ms);
  controller.signal.addEventListener("abort", () => clearTimeout(timer), { once: true });
  return controller.signal;
}
