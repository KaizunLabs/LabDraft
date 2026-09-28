export type BulkIdentity = { number: number };
export type BulkResultIdentity = { practicalNumber: number };

export type BulkCompletion = {
  requested: number;
  succeeded: number;
  generated: number;
  manual: number;
  completed: number;
  failed: number;
  pending: number;
  complete: boolean;
  failedNumbers: number[];
  pendingNumbers: number[];
};

/**
 * One source of truth for bulk completeness and export eligibility.
 *
 * A partial result list is useful for review and retry, but it is not a
 * complete manual. Keeping this calculation independent of React lets both
 * Programming and General bulk flows enforce the same invariant:
 * requested = generated + manual + failed + pending. A partial manifest can
 * still be exported with reserved pages; `complete` means no reservation is
 * needed because every original identity has generated or manual content.
 */
export function summarizeBulkCompletion(
  requestedItems: readonly BulkIdentity[],
  results: readonly BulkResultIdentity[],
  failedItems: readonly BulkIdentity[],
  manualItems: readonly BulkResultIdentity[] = []
): BulkCompletion {
  const requestedNumbers = requestedItems.map((item) => item.number);
  const requestedSet = new Set(requestedNumbers);
  const generatedCandidateSet = new Set(
    results
      .map((item) => item.practicalNumber)
      .filter((number) => requestedSet.has(number))
  );
  const manualSet = new Set(
    manualItems
      .map((item) => item.practicalNumber)
      .filter((number) => requestedSet.has(number))
  );
  const succeededSet = new Set(
    [...generatedCandidateSet].filter((number) => !manualSet.has(number))
  );
  const failedSet = new Set(
    failedItems
      .map((item) => item.number)
      .filter(
        (number) =>
          requestedSet.has(number) && !succeededSet.has(number) && !manualSet.has(number)
      )
  );
  const failedNumbers = requestedNumbers.filter(
    (number) => failedSet.has(number) && !manualSet.has(number)
  );
  const pendingNumbers = requestedNumbers.filter(
    (number) => !succeededSet.has(number) && !manualSet.has(number) && !failedSet.has(number)
  );
  const requested = requestedNumbers.length;
  const generated = requestedNumbers.filter((number) => succeededSet.has(number)).length;
  const manual = requestedNumbers.filter((number) => manualSet.has(number)).length;
  const completed = generated + manual;
  const succeeded = generated;
  const failed = failedNumbers.length;
  const pending = pendingNumbers.length;

  return {
    requested,
    succeeded,
    generated,
    manual,
    completed,
    failed,
    pending,
    complete: requested > 0 && completed === requested && failed === 0 && pending === 0,
    failedNumbers,
    pendingNumbers
  };
}


/**
 * User-facing state for the bulk result panel.
 * Pending slots are expected while a run is active; they are not failures and
 * must not make the UI claim a partial manual is already ready for export.
 */
export function bulkPanelHeading(completion: BulkCompletion, generating: boolean): string {
  if (generating) return "Generating your lab manual";
  return completion.complete ? "Your lab manual is ready" : "Partial manual ready to export";
}
