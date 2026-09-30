import type { PracticalResult } from "@/lib/ai-types";
import type { GeneralPracticalResult } from "@/lib/general-practical";
import { parseFigures, parseScreenshotSpec } from "@/lib/screenshots/spec";

function object(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}
function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}
function rows<K extends string>(value: unknown, keys: readonly K[]): Record<K, string>[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const row = object(item);
    return keys.every((key) => typeof row[key] === "string")
      ? [Object.fromEntries(keys.map((key) => [key, row[key]])) as Record<K, string>] : [];
  });
}

/** Stored JSON may be historical or user supplied; admit only renderable shapes. */
export function savedProgrammingResult(value: unknown): PracticalResult {
  const raw = object(value);
  const result: PracticalResult = {};
  for (const key of ["title", "problemStatement", "aim", "theory", "algorithm", "code", "expectedOutput", "conclusion"] as const) {
    if (typeof raw[key] === "string") result[key] = raw[key];
  }
  result.assumptions = strings(raw.assumptions);
  result.complexityAnalysis = rows(raw.complexityAnalysis, ["algorithm", "time", "auxiliarySpace", "outputSpace"]);
  result.testCases = Array.isArray(raw.testCases) ? raw.testCases.flatMap((item) => {
    const row = rows([item], ["scenario", "input", "expected"])[0];
    const original = object(item);
    return row ? [{ ...row, ...(typeof original.count === "string" ? { count: original.count } : {}) }] : [];
  }) : [];
  result.codeBlocks = Array.isArray(raw.codeBlocks) ? raw.codeBlocks.flatMap((item) => {
    const row = rows([item], ["technology", "code"])[0];
    const original = object(item);
    return row ? [{ ...row, label: typeof original.label === "string" ? original.label : null }] : [];
  }) : [];
  if (Array.isArray(raw.steps)) result.steps = raw.steps.flatMap((item) => {
    const step = object(item);
    if (typeof step.command !== "string" || !step.command.trim() || typeof step.observation !== "string") return [];
    return [{ command: step.command, observation: step.observation, screenshotHint: typeof step.screenshotHint === "string" ? step.screenshotHint : null, screenshot: parseScreenshotSpec(step.screenshot) }];
  });
  result.figures = parseFigures(raw.figures);
  const execution = object(raw.execution);
  if (typeof execution.command === "string" && typeof execution.filename === "string") {
    result.execution = { command: execution.command, filename: execution.filename, inputLines: strings(execution.inputLines), ...(typeof execution.entryPoint === "string" ? { entryPoint: execution.entryPoint } : {}) };
  }
  const verification = object(raw.outputVerification);
  if ((verification.status === "verified" || verification.status === "unverified") && (verification.engine === "sandbox" || verification.engine === "local-jdk" || verification.engine === "model" || verification.engine === "manual")) {
    result.outputVerification = { status: verification.status, engine: verification.engine, ...(typeof verification.note === "string" ? { note: verification.note } : {}) };
  }
  return result;
}

export function savedGeneralResult(value: unknown): GeneralPracticalResult {
  const raw = object(value);
  return { sections: Array.isArray(raw.sections) ? raw.sections.flatMap((item) => {
    const row = object(item);
    if (typeof row.title !== "string" || typeof row.content !== "string") return [];
    const figure = object(row.figure);
    const spec = parseScreenshotSpec(figure.spec);
    return [{ title: row.title, content: row.content, ...(spec && typeof figure.caption === "string" ? { figure: { caption: figure.caption, spec } } : {}) }];
  }) : [] };
}
