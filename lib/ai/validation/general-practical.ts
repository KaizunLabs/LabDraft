/**
 * General Practical validator.
 *
 * Unlike Programming Lab, a general practical's sections are an AI-chosen,
 * title-keyed list (see GeneralPracticalResult): a Maths practical legitimately
 * has no Apparatus, a theory-only one no Observations. So sections are matched
 * by title against concept groups, and the spec's checklist is split by how
 * universal each item actually is:
 *
 *   - REQUIRED (hard issue if absent): Aim, and a Result/Conclusion.
 *     Every experiment record has these regardless of subject.
 *   - EXPECTED (soft warning if absent): Theory, Procedure, Apparatus,
 *     Observations, Viva, Precautions — common but subject-dependent, so their
 *     absence is worth flagging without failing the document.
 *
 * Figures (observation table / labelled diagram) are validated "when required":
 * a section that reads like a readings table but carries no table figure, or an
 * apparatus/circuit section with no diagram, is a soft warning — the content
 * may still be complete in prose.
 */

import type { GeneralPracticalResult, GeneralPracticalSection } from "@/lib/general-practical";
import {
  ResultBuilder,
  findPlaceholder,
  isBlank,
  meaningfulLength,
  weaklyRelated
} from "@/lib/ai/validation/checks";
import type { ValidationResult } from "@/lib/ai/validation/types";

/** Concept groups, matched against a section's title (case-insensitive). */
const CONCEPTS = {
  aim: /\b(aim|objective)\b/i,
  theory: /\b(theory|principle|background)\b/i,
  apparatus: /\b(apparatus|materials?|components?|equipment|tools?|chemicals?|instruments?|reagents?)\b/i,
  procedure: /\b(procedure|steps?|method|construction|algorithm)\b/i,
  observation: /\b(observations?|readings?)\b/i,
  result: /\b(results?|conclusions?|inferences?)\b/i,
  viva: /\bviva\b/i,
  precautions: /\bprecautions?\b/i,
  formula: /\b(formula|formulae|calculation)\b/i,
  diagramSection: /\b(circuit|diagram|ray|apparatus|setup|figure|construction)\b/i
} as const;

type Concept = keyof typeof CONCEPTS;

const REQUIRED_CONCEPTS: Concept[] = ["aim", "result"];
const EXPECTED_CONCEPTS: { concept: Concept; label: string }[] = [
  { concept: "theory", label: "Theory" },
  { concept: "procedure", label: "Procedure" },
  { concept: "apparatus", label: "Apparatus / Materials" },
  { concept: "observation", label: "Observations" },
  { concept: "viva", label: "Viva Questions" },
  { concept: "precautions", label: "Precautions" }
];

const CONCEPT_LABEL: Record<Concept, string> = {
  aim: "Aim",
  theory: "Theory",
  apparatus: "Apparatus",
  procedure: "Procedure",
  observation: "Observations",
  result: "Result / Conclusion",
  viva: "Viva Questions",
  precautions: "Precautions",
  formula: "Formula / Calculations",
  diagramSection: "Diagram"
};

const MIN_SECTION_CHARS = 12;

const hasConcept = (sections: GeneralPracticalSection[], concept: Concept) =>
  sections.some((s) => CONCEPTS[concept].test(s.title));

const firstOf = (sections: GeneralPracticalSection[], concept: Concept) =>
  sections.find((s) => CONCEPTS[concept].test(s.title));

/** A section whose prose implies tabular data (an observations/readings table)
 *  even before we look at whether a figure was attached. */
function readsLikeTable(section: GeneralPracticalSection): boolean {
  if (CONCEPTS.observation.test(section.title)) return true;
  return /\btable\b/i.test(section.content) && /\b(reading|trial|s\.?\s*no|sr\.?\s*no)\b/i.test(section.content);
}

export function validateGeneralPractical(result: GeneralPracticalResult): ValidationResult {
  const builder = new ResultBuilder();
  const sections = Array.isArray(result?.sections) ? result.sections : [];

  if (sections.length === 0) {
    builder.missingSection("sections", "The practical has no sections at all.");
    builder.suggest("Regenerate — the result contains no sections.");
    return builder.build();
  }

  // ── Per-section content integrity (hard) ───────────────────────────────
  for (const section of sections) {
    const title = section.title?.trim() || "(untitled)";
    if (isBlank(section.content)) {
      builder.issue("empty-section", `Section "${title}" has no content.`, title);
      builder.suggest(`Fill in the "${title}" section — it is empty.`);
      continue;
    }
    if (meaningfulLength(section.content) < MIN_SECTION_CHARS) {
      builder.issue("thin-section", `Section "${title}" is too short to be real content.`, title);
    }
    const placeholder = findPlaceholder(section.content);
    if (placeholder) {
      builder.issue("placeholder", `Section "${title}" contains a ${placeholder}.`, title);
      builder.suggest(`Replace the ${placeholder} in "${title}" with real content.`);
    }
  }

  // ── Required concepts (hard) ────────────────────────────────────────────
  for (const concept of REQUIRED_CONCEPTS) {
    if (!hasConcept(sections, concept)) {
      builder.missingSection(concept, `No ${CONCEPT_LABEL[concept]} section was generated.`);
      builder.suggest(`Add a ${CONCEPT_LABEL[concept]} section.`);
    }
  }

  // ── Expected concepts (soft) ────────────────────────────────────────────
  for (const { concept, label } of EXPECTED_CONCEPTS) {
    if (!hasConcept(sections, concept)) {
      builder.warn("missing-expected-section", `No ${label} section was generated.`, concept);
      builder.suggest(`Consider adding a ${label} section if it fits this experiment.`);
    }
  }

  // ── Figures "when required" (soft) ──────────────────────────────────────
  for (const section of sections) {
    if (readsLikeTable(section) && section.figure?.spec.tool !== "table") {
      builder.warn(
        "missing-observation-table",
        `Section "${section.title}" reads like a readings table but has no observation table figure.`,
        section.title
      );
      builder.suggest(`Attach an observation table to "${section.title}".`);
    }
  }
  const diagramSection = firstOf(sections, "diagramSection");
  if (diagramSection && diagramSection.figure?.spec.tool !== "diagram") {
    builder.warn(
      "missing-diagram",
      `Section "${diagramSection.title}" describes a setup/circuit but has no labelled diagram.`,
      diagramSection.title
    );
    builder.suggest(`Attach a labelled diagram to "${diagramSection.title}".`);
  }

  // ── Formula consistency (soft) ──────────────────────────────────────────
  const formula = firstOf(sections, "formula");
  if (formula && !isBlank(formula.content) && !/[=∝]/.test(formula.content)) {
    builder.warn(
      "formula-missing-equation",
      `Section "${formula.title}" is a formula/calculation section but states no equation.`,
      formula.title
    );
    builder.suggest(`Add the actual formula(e) to "${formula.title}".`);
  }

  // ── Units consistency (soft) ────────────────────────────────────────────
  // A readings/result section full of numbers with no unit token anywhere is a
  // likely units omission. Deliberately lenient — pure counts and ratios
  // legitimately have no units.
  for (const concept of ["observation", "result"] as const) {
    const section = firstOf(sections, concept);
    if (!section || isBlank(section.content)) continue;
    const hasNumbers = /\d/.test(section.content);
    const hasUnit = /\d\s*(?:[a-zA-ZµΩ°%]+|\([^)]*\))|\b(?:units?|m\/s|kg|cm|mm|volts?|amp)/i.test(
      section.content
    );
    if (hasNumbers && !hasUnit && /\b(measure|value|reading|voltage|current|length|mass|time|temperature)\b/i.test(section.content)) {
      builder.warn(
        "units-missing",
        `Section "${section.title}" reports measured values but no units are visible.`,
        section.title
      );
      builder.suggest(`Check that readings in "${section.title}" carry units.`);
    }
  }

  // ── Conclusion consistency (soft) ───────────────────────────────────────
  const aim = firstOf(sections, "aim");
  const result_ = firstOf(sections, "result");
  if (
    aim &&
    result_ &&
    !isBlank(aim.content) &&
    !isBlank(result_.content) &&
    weaklyRelated(aim.content, result_.content, 0.08)
  ) {
    builder.warn(
      "conclusion-aim-mismatch",
      `The ${result_.title} shares almost no vocabulary with the Aim — it may not address the experiment.`,
      result_.title
    );
    builder.suggest("Verify the Result/Conclusion reflects the stated Aim.");
  }

  return builder.build();
}
