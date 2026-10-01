/**
 * Programming Lab validator.
 *
 * Validates a finished `PracticalResult` against the sections that were
 * actually requested. Section selection is user-driven in this app (see
 * SECTION_TO_FIELD / the generate route), so validating every section
 * unconditionally would raise false failures for a manual the user chose to
 * generate without, say, Theory. The caller passes the requested sections;
 * absent, we assume all of them were wanted.
 *
 * Hard issues: missing/empty/placeholder required section, broken code fence.
 * Soft warnings: language mismatch, missing imports, weak cross-references —
 * all heuristic, so none of them fails an otherwise-complete result.
 */

import {
  PRACTICAL_SECTIONS,
  SECTION_LABELS,
  type PracticalResult,
  type PracticalSection
} from "@/lib/ai-types";
import {
  ResultBuilder,
  detectLanguage,
  findPlaceholder,
  hasBalancedCodeFences,
  languageSignatureScore,
  meaningfulLength,
  toKnownLanguage,
  weaklyRelated,
  isBlank
} from "@/lib/ai/validation/checks";
import type { ValidationResult } from "@/lib/ai/validation/types";
import { codeReadsProgramInput } from "@/lib/program-input";

export type ProgrammingLabValidationOptions = {
  /** The user's selected language, used for the language-match and imports
   *  checks. Unknown/"Other"/stack languages skip those (they're ambiguous). */
  language?: string;
  /** Which sections were requested. Defaults to all — only these are treated
   *  as required. */
  sections?: PracticalSection[];
  /** Runtime values represented in the execution transcript. */
  programInputs?: string[];
  /** Interactive tasks must demonstrably read values at runtime. */
  requireInteractiveInput?: boolean;
};

/**
 * Minimum meaningful characters before a present section counts as "thin".
 * Per-section because the sections differ in nature: an Output can legitimately
 * be a single number ("2"), code can be one short line, but a Theory or
 * Conclusion of a few characters is a stub. Output is therefore exempt (its
 * mere presence is checked separately).
 */
function minCharsFor(section: PracticalSection): number {
  if (section === "output") return 0;
  if (section === "code") return 5;
  return 15;
}

/** Import heuristics: a module reference that needs a matching import. Purely
 *  advisory — emitted as warnings because false positives are easy (e.g. a
 *  name that merely looks like a module). */
const IMPORT_HEURISTICS: Partial<Record<string, { use: RegExp; importer: RegExp; hint: string }[]>> = {
  Python: [
    { use: /\bmath\.\w+/, importer: /\bimport\s+math\b/, hint: "uses math.* without `import math`" },
    { use: /\brandom\.\w+/, importer: /\bimport\s+random\b/, hint: "uses random.* without `import random`" },
    { use: /\bsys\.\w+/, importer: /\bimport\s+sys\b/, hint: "uses sys.* without `import sys`" }
  ],
  Java: [
    {
      use: /\bnew\s+Scanner\b/,
      importer: /\bimport\s+java\.util\.Scanner\b|\bimport\s+java\.util\.\*/,
      hint: "uses Scanner without `import java.util.Scanner`"
    }
  ],
  C: [
    { use: /\bprintf\s*\(/, importer: /#include\s*<stdio\.h>/, hint: "uses printf without `#include <stdio.h>`" }
  ]
};

/** Resolves the Code section's text regardless of how it is stored: the flat
 *  `code` string for a single-language practical, or the concatenated
 *  per-technology blocks for a stack one. Without this a stack practical would
 *  read as a missing Code section, since `result.code` is undefined there. */
function codeText(result: PracticalResult): string {
  if (!isBlank(result.code)) return result.code as string;
  if (result.codeBlocks?.length) {
    return result.codeBlocks.map((b) => b.code).join("\n\n");
  }
  return "";
}

/** Resolves the Output section's text regardless of how it is stored:
 *  `expectedOutput` for IDE practicals, or the `steps[]` transcript for
 *  terminal ones. Returns "" when neither is present. */
function outputText(result: PracticalResult): string {
  if (!isBlank(result.expectedOutput)) return result.expectedOutput as string;
  if (result.steps && result.steps.length > 0) {
    return result.steps.map((s) => `${s.command}\n${s.observation}`).join("\n");
  }
  return "";
}

export function validateProgrammingLab(
  result: PracticalResult,
  options: ProgrammingLabValidationOptions = {}
): ValidationResult {
  const builder = new ResultBuilder();
  const required = options.sections?.length ? options.sections : [...PRACTICAL_SECTIONS];
  const requiredSet = new Set<PracticalSection>(required);

  // Per-section text, resolving the output section's dual storage.
  const textOf = (section: PracticalSection): string => {
    if (section === "output") return outputText(result);
    if (section === "code") return codeText(result);
    return ((result[section as keyof PracticalResult] as string) ?? "");
  };

  // ── Presence, emptiness, placeholder, per required section ──────────────
  for (const section of required) {
    const label = SECTION_LABELS[section];
    const text = textOf(section);

    if (isBlank(text)) {
      builder.missingSection(section, `${label} section is missing or empty.`);
      builder.suggest(`Add the ${label} section — it was requested but is absent.`);
      continue;
    }
    if (meaningfulLength(text) < minCharsFor(section)) {
      builder.issue("thin-section", `${label} section is too short to be real content.`, section);
      builder.suggest(`Expand the ${label} section; it currently has almost no content.`);
    }
    const placeholder = findPlaceholder(text);
    if (placeholder) {
      builder.issue("placeholder", `${label} section contains a ${placeholder}.`, section);
      builder.suggest(`Replace the ${placeholder} in ${label} with real content.`);
    }
  }

  // ── Code-specific checks ────────────────────────────────────────────────
  if (requiredSet.has("code") && !isBlank(codeText(result))) {
    const code = codeText(result);

    if (!hasBalancedCodeFences(code)) {
      builder.issue("broken-code-block", "Code block has an unbalanced Markdown fence (```).", "code");
      builder.suggest("Fix the Code section — it has an unterminated ``` fence.");
    }

    const readsStdin = codeReadsProgramInput(code);
    if (options.requireInteractiveInput && !readsStdin) {
      builder.issue(
        "missing-interactive-input",
        "This practical requires user input, but the code does not read any runtime values.",
        "code"
      );
      builder.suggest("Read and validate the user's values instead of embedding the example operands in code.");
    }
    if (readsStdin && options.programInputs !== undefined && options.programInputs.length === 0) {
      builder.issue(
        "unrepresented-program-input",
        "Code reads from stdin, but no Program Inputs were supplied for the execution transcript.",
        "code"
      );
      builder.suggest(
        "Embed deterministic sample values or supply Program Inputs so the displayed output can be reproduced."
      );
    }

    // Per-technology check, newly possible: a stack's joined language name
    // ("Python + HTML + CSS") resolves to null via toKnownLanguage, so before
    // the code section was split this check silently did nothing for every
    // stack practical. Each block now carries its own technology, so each can
    // be checked against the language it claims to be.
    for (const block of result.codeBlocks ?? []) {
      const blockLanguage = toKnownLanguage(block.technology);
      if (!blockLanguage) continue;
      const detected = detectLanguage(block.code);
      if (languageSignatureScore(block.code, blockLanguage) === 0 && detected && detected !== blockLanguage) {
        builder.warn(
          "language-mismatch",
          `The ${block.technology} code block reads like ${detected}.`,
          "code"
        );
        builder.suggest(`Confirm the ${block.technology} block contains ${block.technology}, not ${detected}.`);
      }
    }

    const known = toKnownLanguage(options.language);
    if (known) {
      // Only flag a mismatch when the code clearly looks like ANOTHER language,
      // not merely when it fails to look like the selected one (short snippets
      // legitimately match nothing).
      const selectedScore = languageSignatureScore(code, known);
      const detected = detectLanguage(code);
      if (selectedScore === 0 && detected && detected !== known) {
        builder.warn(
          "language-mismatch",
          `Code was requested as ${known} but reads like ${detected}.`,
          "code"
        );
        builder.suggest(`Confirm the Code section is written in ${known}, not ${detected}.`);
      }

      for (const rule of IMPORT_HEURISTICS[known] ?? []) {
        if (rule.use.test(code) && !rule.importer.test(code)) {
          builder.warn("missing-import", `Code ${rule.hint}.`, "code");
          builder.suggest(`Check the Code section's imports: it ${rule.hint}.`);
        }
      }
    }
  }

  // ── Cross-reference checks (all soft) ───────────────────────────────────
  // Output should reference the code it supposedly came from. Near-zero token
  // overlap means the output was written for a different program.
  if (
    requiredSet.has("code") &&
    requiredSet.has("output") &&
    !isBlank(codeText(result)) &&
    !isBlank(outputText(result))
  ) {
    if (weaklyRelated(outputText(result), codeText(result), 0.1)) {
      builder.warn(
        "output-code-mismatch",
        "Output shares almost no vocabulary with the code — it may not reflect this program.",
        "output"
      );
      builder.suggest("Verify the Output section actually corresponds to the generated Code.");
    }
  }

  // Algorithm should describe the code it accompanies.
  if (
    requiredSet.has("algorithm") &&
    requiredSet.has("code") &&
    !isBlank(result.algorithm) &&
    !isBlank(codeText(result))
  ) {
    if (weaklyRelated(result.algorithm as string, codeText(result), 0.08)) {
      builder.warn(
        "algorithm-code-mismatch",
        "Algorithm shares almost no vocabulary with the code — they may describe different logic.",
        "algorithm"
      );
      builder.suggest("Verify the Algorithm matches what the Code actually implements.");
    }
  }

  // Conclusion should relate back to the aim.
  if (
    requiredSet.has("conclusion") &&
    !isBlank(result.conclusion) &&
    !isBlank(result.aim) &&
    weaklyRelated(result.aim as string, result.conclusion as string, 0.1)
  ) {
    builder.warn(
      "conclusion-aim-mismatch",
      "Conclusion shares almost no vocabulary with the aim — it may not address what was asked.",
      "conclusion"
    );
    builder.suggest("Verify the Conclusion reflects the practical's Aim.");
  }

  return builder.build();
}
