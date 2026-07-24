/**
 * AI Quality Engine — universal output validation (Phase 1.1).
 *
 * Public entry point. Import a specific validator, or use the `validate()`
 * dispatcher when the generator kind is only known at runtime. Every path
 * returns the identical `ValidationResult` shape.
 *
 * This engine is validation-only: it never regenerates, mutates, or calls a
 * provider. It sits between a finished generation result and the PDF/DOCX
 * exporters as a pure inspection step, and is deliberately not yet wired into
 * any route — wiring is a later phase's decision, and this phase must not
 * change API routes or business logic.
 */

import type { GeneralPracticalResult } from "@/lib/general-practical";
import type { PracticalResult } from "@/lib/ai-types";
import {
  validateProgrammingLab,
  type ProgrammingLabValidationOptions
} from "@/lib/ai/validation/programming-lab";
import { validateGeneralPractical } from "@/lib/ai/validation/general-practical";
import {
  validateCodeStudio,
  type CodeStudioResult,
  type CodeStudioValidationOptions
} from "@/lib/ai/validation/code-studio";
import type { ValidationResult } from "@/lib/ai/validation/types";

export type { ValidationResult, ValidationIssue, IssueSeverity } from "@/lib/ai/validation/types";
export { SCORE_WEIGHTS } from "@/lib/ai/validation/types";
export * from "@/lib/ai/validation/checks";
export { validateProgrammingLab, type ProgrammingLabValidationOptions };
export { validateGeneralPractical };
export { validateCodeStudio, type CodeStudioResult, type CodeStudioValidationOptions };

/** The generator kinds the engine can validate. */
export type ValidationKind = "programming-lab" | "general-practical" | "code-studio";

/** Discriminated input for the runtime dispatcher, so a caller that receives a
 *  result plus a kind label doesn't need to branch by hand. */
export type ValidationInput =
  | { kind: "programming-lab"; result: PracticalResult; options?: ProgrammingLabValidationOptions }
  | { kind: "general-practical"; result: GeneralPracticalResult }
  | { kind: "code-studio"; result: CodeStudioResult; options?: CodeStudioValidationOptions };

/** Routes a result to its validator by `kind`. */
export function validate(input: ValidationInput): ValidationResult {
  switch (input.kind) {
    case "programming-lab":
      return validateProgrammingLab(input.result, input.options);
    case "general-practical":
      return validateGeneralPractical(input.result);
    case "code-studio":
      return validateCodeStudio(input.result, input.options);
  }
}
