const PDF_TEXT_REPLACEMENTS: Readonly<Record<string, string>> = {
  "\u00a0": " ",
  "\u2010": "-",
  "\u2011": "-",
  "\u2012": "-",
  "\u2013": "-",
  "\u2014": "-",
  "\u2212": "-",
  "\u2018": "'",
  "\u2019": "'",
  "\u201c": '"',
  "\u201d": '"',
  "\u2022": "-",
  "\u2026": "...",
  "\u2190": "<-",
  "\u2192": "->",
  "\u2194": "<->",
  "\u21d2": "=>",
  "\u00d7": "x"
};

/**
 * Replaces common prose punctuation that the built-in PDF Base-14 fonts do
 * not encode reliably. Code is deliberately excluded by callers so source
 * text is never rewritten for presentation.
 */
export function normalizePdfText(text: string): string {
  return Array.from(text, (character) => PDF_TEXT_REPLACEMENTS[character] ?? character).join("");
}

// Require whitespace (or end-of-line) after the marker. Without that guard,
// mathematical prose such as `1.5 * n operations` is misread as a numbered
// step and loses its `1.` prefix.
const TOP_LEVEL_NUMBER = /^\d+[.)\]](?:\s+|$)/;
const NESTED_MARKER = /^(?:[a-zA-Z][.)\]]|[-*])\s+/;

/**
 * Normalizes algorithm prose while preserving mixed hierarchy. The renderer
 * owns top-level numbering, so model-provided numeric prefixes are replaced
 * with a clean sequence; lettered and bulleted substeps stay indented.
 */
export function normalizeAlgorithmLines(raw: string): string[] {
  const lines = raw
    .trim()
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length === 0) return ["-"];

  const hasTopLevelNumbers = lines.some((line) => TOP_LEVEL_NUMBER.test(line));
  if (!hasTopLevelNumbers) {
    return lines.map((line, index) => `${index + 1}. ${line.replace(/^[-*]\s+/, "")}`);
  }

  let topLevelIndex = 0;
  return lines.map((line) => {
    if (TOP_LEVEL_NUMBER.test(line)) {
      topLevelIndex += 1;
      return `${topLevelIndex}. ${line.replace(TOP_LEVEL_NUMBER, "")}`;
    }
    if (NESTED_MARKER.test(line)) return `   ${line}`;
    return `   ${line}`;
  });
}
