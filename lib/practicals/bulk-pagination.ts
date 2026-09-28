import type { BulkManifestItem, BulkReservationContext } from "@/lib/practicals/bulk-manifest";

export const MIN_RESERVED_PAGES = 1;
export const MAX_RESERVED_PAGES = 5;

const SECTION_WEIGHTS: Record<string, number> = {
  aim: 0.25,
  theory: 0.65,
  algorithm: 0.7,
  code: 1.2,
  output: 0.65,
  conclusion: 0.25
};

function clampReservedPages(value: number): number {
  return Math.max(MIN_RESERVED_PAGES, Math.min(MAX_RESERVED_PAGES, Math.round(value)));
}

function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

/** Stable bounded policy for failed/manual slots. It uses requested content
 * shape first, then nudges toward the measured typical successful footprint
 * from the same batch. It never calls AI and has no exporter-specific magic. */
export function estimateReservedPages(
  context: BulkReservationContext,
  generatedBatchPageStats: readonly number[] = []
): number {
  const normalized = context.sections.map((section) => section.toLowerCase());
  const sectionWeight = normalized.reduce(
    (sum, section) => sum + (SECTION_WEIGHTS[section] ?? 0.45),
    0
  );
  const terminalWeight =
    context.environment && context.environment !== "ide" ? 0.35 : 0;
  const figureWeight = context.hasFigures ? 0.6 : 0;
  const structuralEstimate = clampReservedPages(
    Math.ceil(0.4 + sectionWeight / 1.6 + terminalWeight + figureWeight)
  );
  const typical = median(generatedBatchPageStats);
  return typical === null
    ? structuralEstimate
    : clampReservedPages((structuralEstimate + typical) / 2);
}

export type BulkPagePlanItem<TResult> = BulkManifestItem<TResult> & {
  startPage: number;
  pageCount: number;
};

export function planBulkPages<TResult>(options: {
  manifest: readonly BulkManifestItem<TResult>[];
  firstBodyPage: number;
  measuredPageCounts: ReadonlyMap<number, number>;
}): BulkPagePlanItem<TResult>[] {
  const measuredStats = options.manifest
    .filter((item) => item.status === "generated" || item.status === "manual")
    .map((item) => options.measuredPageCounts.get(item.practicalNumber))
    .filter((value): value is number => typeof value === "number" && value > 0);
  let nextPage = options.firstBodyPage;

  return options.manifest.map((item) => {
    const pageCount =
      item.status === "generated" || item.status === "manual"
        ? Math.max(1, options.measuredPageCounts.get(item.practicalNumber) ?? 1)
        : estimateReservedPages(item.reservation, measuredStats);
    const planned: BulkPagePlanItem<TResult> = {
      ...item,
      reservedPageCount: item.status === "failed" || item.status === "pending" ? pageCount : 0,
      startPage: nextPage,
      pageCount
    };
    nextPage += pageCount;
    return planned;
  });
}
