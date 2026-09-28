import type {
  OutputVerification,
  PracticalResult,
  PracticalSection,
  ResolvedPracticalEnvironment
} from "@/lib/ai-types";
import type { GeneralPracticalResult } from "@/lib/general-practical";

export type BulkSlotStatus = "pending" | "generated" | "failed" | "manual";

export type BulkReservationContext = {
  sections: readonly string[];
  environment?: ResolvedPracticalEnvironment;
  hasFigures?: boolean;
};

/** Permanent identity for one requested practical. Generation changes the
 * slot's content/status, never its number, title, or position in this list. */
export type BulkManifestItem<TResult> = {
  practicalNumber: number;
  originalTitleOrAim: string;
  status: BulkSlotStatus;
  result?: TResult;
  failureReason?: string;
  reservedPageCount: number;
  reservation: BulkReservationContext;
};

export type BulkRequestedIdentity = { number: number; title?: string; aim?: string };
export type BulkGeneratedIdentity<TResult> = {
  practicalNumber: number;
  result: TResult;
};
export type BulkFailedIdentity = {
  number: number;
  error: string;
};

export function failedBulkManifestItems<TResult>(
  manifest: readonly BulkManifestItem<TResult>[]
): BulkManifestItem<TResult>[] {
  return manifest.filter((item) => item.status === "failed");
}

export function safeBulkFailureReason(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error ?? "");
  if (/^Aim is too long \(max \d+ characters\)\.$/.test(message)) return message;
  if (/cancel/i.test(message)) return "Generation was cancelled.";
  if (/timed?\s*out|timeout|abort/i.test(message)) return "Request timed out.";
  if (/validat|consisten|correctness|schema|could not be verified/i.test(message)) {
    return "Generated result failed correctness validation.";
  }
  if (/temporar|unavailable|capacity|quota|rate|429|502|503|504/i.test(message)) {
    return "Provider temporarily unavailable.";
  }
  return "Generation could not be completed.";
}

export function buildBulkManifest<TResult>(options: {
  requested: readonly BulkRequestedIdentity[];
  generated: readonly BulkGeneratedIdentity<TResult>[];
  failed: readonly BulkFailedIdentity[];
  manual?: readonly BulkGeneratedIdentity<TResult>[];
  reservation: BulkReservationContext;
  estimateReservedPages: (context: BulkReservationContext) => number;
}): BulkManifestItem<TResult>[] {
  const generated = new Map(options.generated.map((item) => [item.practicalNumber, item.result]));
  const manual = new Map((options.manual ?? []).map((item) => [item.practicalNumber, item.result]));
  const failed = new Map(options.failed.map((item) => [item.number, safeBulkFailureReason(item.error)]));

  return options.requested.map((item) => {
    const originalTitleOrAim = (item.title ?? item.aim ?? "").trim();
    const manualResult = manual.get(item.number);
    const generatedResult = generated.get(item.number);
    const failureReason = failed.get(item.number);
    const reservedPageCount = options.estimateReservedPages(options.reservation);
    if (manualResult) {
      return {
        practicalNumber: item.number,
        originalTitleOrAim,
        status: "manual",
        result: manualResult,
        reservedPageCount: 0,
        reservation: options.reservation
      };
    }
    if (generatedResult) {
      return {
        practicalNumber: item.number,
        originalTitleOrAim,
        status: "generated",
        result: generatedResult,
        reservedPageCount: 0,
        reservation: options.reservation
      };
    }
    if (failureReason) {
      return {
        practicalNumber: item.number,
        originalTitleOrAim,
        status: "failed",
        failureReason,
        reservedPageCount,
        reservation: options.reservation
      };
    }
    return {
      practicalNumber: item.number,
      originalTitleOrAim,
      status: "pending",
      reservedPageCount,
      reservation: options.reservation
    };
  });
}

export type ManualSectionKey = "aim" | "theory" | "algorithm" | "code" | "output" | "conclusion";
export type ManualPracticalDraft = Record<ManualSectionKey, string>;

export function emptyManualDraft(originalTitleOrAim: string): ManualPracticalDraft {
  return {
    aim: originalTitleOrAim,
    theory: "",
    algorithm: "",
    code: "",
    output: "",
    conclusion: ""
  };
}

export function isManualDraftSufficient(
  draft: ManualPracticalDraft,
  sections: readonly ManualSectionKey[]
): boolean {
  if (!draft.aim.trim()) return false;
  const substantive = sections.filter((section) => section !== "aim");
  return substantive.length === 0 || substantive.some((section) => draft[section].trim().length > 0);
}

export function programmingResultFromManualDraft(
  originalTitleOrAim: string,
  draft: ManualPracticalDraft,
  sections: readonly PracticalSection[]
): PracticalResult {
  const included = new Set<PracticalSection>(["aim", ...sections]);
  const outputVerification: OutputVerification | undefined =
    included.has("output") && draft.output.trim()
      ? {
          status: "unverified",
          engine: "manual",
          note: "Manually supplied output — not runtime verified."
        }
      : undefined;
  return {
    title: originalTitleOrAim,
    problemStatement: originalTitleOrAim,
    aim: draft.aim.trim(),
    ...(included.has("theory") && draft.theory.trim() ? { theory: draft.theory.trim() } : {}),
    ...(included.has("algorithm") && draft.algorithm.trim() ? { algorithm: draft.algorithm.trim() } : {}),
    ...(included.has("code") && draft.code.trim() ? { code: draft.code.trim() } : {}),
    ...(included.has("output") && draft.output.trim()
      ? { expectedOutput: draft.output.trim(), outputVerification }
      : {}),
    ...(included.has("conclusion") && draft.conclusion.trim()
      ? { conclusion: draft.conclusion.trim() }
      : {})
  };
}

const GENERAL_MANUAL_LABELS: Record<ManualSectionKey, string> = {
  aim: "Aim",
  theory: "Theory",
  algorithm: "Algorithm",
  code: "Code",
  output: "Output (manually supplied; not runtime verified)",
  conclusion: "Conclusion"
};

export function generalResultFromManualDraft(
  draft: ManualPracticalDraft,
  sections: readonly ManualSectionKey[]
): GeneralPracticalResult {
  return {
    sections: sections
      .filter((section) => draft[section].trim())
      .map((section) => ({ title: GENERAL_MANUAL_LABELS[section], content: draft[section].trim() }))
  };
}
