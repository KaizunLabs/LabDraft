/**
 * Code Studio validator.
 *
 * The route's actual response is `{ code, output }` (see
 * app/api/code-studio/route.ts). The spec's "Explanation", "Stack" and "File"
 * items are validated when present but never required, since the shipped
 * schema does not include them — flagging their absence as a hard failure
 * would contradict the real contract. `code` and `output` are the two fields
 * that must exist.
 */

import {
  ResultBuilder,
  detectLanguage,
  findPlaceholder,
  hasBalancedCodeFences,
  isBlank,
  languageSignatureScore,
  meaningfulLength,
  toKnownLanguage,
  weaklyRelated
} from "@/lib/ai/validation/checks";
import type { ValidationResult } from "@/lib/ai/validation/types";

/** Superset of the shipped `{ code, output }` plus the optional spec fields.
 *  Anything absent is simply not checked, never failed. */
export type CodeStudioResult = {
  code?: string;
  output?: string;
  /** Not in the shipped schema; validated only if a caller supplies it. */
  explanation?: string;
};

export type CodeStudioValidationOptions = {
  /** Single-technology selection, for language-match checks. */
  language?: string;
  /** Technology Stack mode: every listed technology should appear in the
   *  generated code/output, else the stack is inconsistent. */
  stack?: string[];
};

const MIN_CODE_CHARS = 8;
const MIN_OUTPUT_CHARS = 1;

/** Filenames a piece of text references, e.g. `main.py`, `styles.css`. */
function referencedFiles(text: string): Set<string> {
  const matches = text.match(/\b[\w-]+\.(?:py|js|ts|jsx|tsx|java|c|cpp|h|html|css|sql|json|sh|csv|txt|xml|yml|yaml)\b/gi) ?? [];
  return new Set(matches.map((f) => f.toLowerCase()));
}

export function validateCodeStudio(
  result: CodeStudioResult,
  options: CodeStudioValidationOptions = {}
): ValidationResult {
  const builder = new ResultBuilder();

  // ── Code (required) ─────────────────────────────────────────────────────
  if (isBlank(result.code)) {
    builder.missingSection("code", "No code was generated.");
    builder.suggest("Generate code — the result has none.");
  } else {
    const code = result.code as string;
    if (meaningfulLength(code) < MIN_CODE_CHARS) {
      builder.issue("thin-section", "Generated code is too short to be real.", "code");
    }
    const placeholder = findPlaceholder(code);
    if (placeholder) {
      builder.issue("placeholder", `Code contains a ${placeholder}.`, "code");
      builder.suggest(`Replace the ${placeholder} in the code with a real implementation.`);
    }
    if (!hasBalancedCodeFences(code)) {
      builder.issue("broken-code-block", "Code has an unbalanced Markdown fence (```).", "code");
      builder.suggest("Fix the code — it has an unterminated ``` fence.");
    }

    // Language match (soft) — only when the code clearly looks like something
    // else, mirroring the Programming Lab rule.
    const known = toKnownLanguage(options.language);
    if (known && languageSignatureScore(code, known) === 0) {
      const detected = detectLanguage(code);
      if (detected && detected !== known) {
        builder.warn("language-mismatch", `Code was requested as ${known} but reads like ${detected}.`, "code");
        builder.suggest(`Confirm the code is ${known}, not ${detected}.`);
      }
    }
  }

  // ── Output (required) ───────────────────────────────────────────────────
  if (isBlank(result.output)) {
    builder.missingSection("output", "No output was produced.");
    builder.suggest("Produce program output — the result has none.");
  } else {
    const output = result.output as string;
    if (meaningfulLength(output) < MIN_OUTPUT_CHARS) {
      builder.issue("thin-section", "Output is empty.", "output");
    }
    const placeholder = findPlaceholder(output);
    if (placeholder) {
      builder.issue("placeholder", `Output contains a ${placeholder}.`, "output");
    }
  }

  // ── Explanation (optional → soft) ───────────────────────────────────────
  if (result.explanation !== undefined && isBlank(result.explanation)) {
    builder.warn("empty-explanation", "An explanation field was supplied but is empty.", "explanation");
  }

  // ── Output references the code (soft) ───────────────────────────────────
  if (!isBlank(result.code) && !isBlank(result.output)) {
    if (weaklyRelated(result.output as string, result.code as string, 0.1)) {
      builder.warn(
        "output-code-mismatch",
        "Output shares almost no vocabulary with the code — it may not be this program's output.",
        "output"
      );
      builder.suggest("Verify the output actually comes from running the generated code.");
    }
  }

  // ── Stack consistency (soft) ────────────────────────────────────────────
  if (options.stack && options.stack.length > 0) {
    const haystack = `${result.code ?? ""}\n${result.output ?? ""}`.toLowerCase();
    for (const tech of options.stack) {
      // A technology named in the stack that never appears in the generated
      // artifact suggests the code didn't actually use it.
      const needle = tech.trim().toLowerCase();
      if (needle && !haystack.includes(needle)) {
        builder.warn("stack-inconsistent", `Stack lists "${tech}" but the code never references it.`, "code");
        builder.suggest(`Confirm the code actually uses "${tech}" as the stack claims.`);
      }
    }
  }

  // ── File consistency (soft) ─────────────────────────────────────────────
  // A file named in the output but never defined/opened in the code is a
  // likely inconsistency between the two.
  if (!isBlank(result.code) && !isBlank(result.output)) {
    const inCode = referencedFiles(result.code as string);
    for (const file of referencedFiles(result.output as string)) {
      if (!inCode.has(file)) {
        builder.warn("file-inconsistent", `Output references "${file}" which the code never mentions.`, "output");
        builder.suggest(`Reconcile the file "${file}" between the code and its output.`);
      }
    }
  }

  return builder.build();
}
