import { describe, expect, it } from "vitest";
import AdmZip from "adm-zip";
import { Packer } from "docx";
import type { PracticalResult } from "@/lib/ai-types";
import {
  buildBulkManifest,
  emptyManualDraft,
  programmingResultFromManualDraft,
  type BulkManifestItem
} from "@/lib/practicals/bulk-manifest";
import { estimateReservedPages, planBulkPages } from "@/lib/practicals/bulk-pagination";
import { buildCombinedGeneralManualPdf, buildCombinedLabManualPdf } from "@/lib/labManualPdf";
import { buildCombinedGeneralManualDocx, buildCombinedLabManualDocx } from "@/lib/labManualDocx";
import type { GeneralPracticalResult } from "@/lib/general-practical";

const requested = Array.from({ length: 10 }, (_, index) => ({
  number: index + 1,
  aim: `Original practical ${index + 1}`
}));
const generatedNumbers = [1, 3, 4, 6, 7, 8, 9, 10];
const generated = generatedNumbers.map((practicalNumber) => ({
  practicalNumber,
  result: {
    title: `Generated title ${practicalNumber}`,
    aim: `Generated aim ${practicalNumber}`,
    code: `print(${practicalNumber})`
  } satisfies PracticalResult
}));
const failures = [
  { number: 2, error: "provider 503 secret-provider-id token=do-not-export" },
  { number: 5, error: "schema validation exposed-internal-detail" }
];
const reservation = {
  sections: ["aim", "theory", "algorithm", "code", "output", "conclusion"],
  environment: "terminal" as const,
  hasFigures: false
};

function fixtureManifest() {
  return buildBulkManifest<PracticalResult>({
    requested,
    generated,
    failed: failures,
    reservation,
    estimateReservedPages
  });
}

function pageText(doc: ReturnType<typeof buildCombinedLabManualPdf>, pageNumber: number): string {
  const raw = (doc.internal.pages as unknown as string[][])[pageNumber].join("\n");
  const re = /\(((?:[^()\\]|\\.)*)\)\s*Tj/g;
  const out: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = re.exec(raw))) out.push(match[1]);
  return out.join(" ");
}

describe("permanent bulk manifest and reserved pagination", () => {
  it("keeps all 10 identities and exports real reserved pages for failures 2 and 5", async () => {
    const manifest = fixtureManifest();
    expect(manifest).toHaveLength(10);
    expect(manifest.map((item) => item.practicalNumber)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(manifest.map((item) => item.originalTitleOrAim)).toEqual(
      requested.map((item) => item.aim)
    );
    expect(manifest.filter((item) => item.status === "failed").map((item) => item.practicalNumber)).toEqual([2, 5]);

    const pdf = buildCombinedLabManualPdf("Algorithms", "Python", manifest);
    const raw = pdf.output();
    expect(raw).toContain("This practical could not be generated automatically.");
    expect(raw).toContain("Reserved for manual completion");
    expect(raw).not.toContain("secret-provider-id");
    expect(raw).not.toContain("exposed-internal-detail");
    expect(pageText(pdf, 2)).toContain("Practical - 1");
    expect(pageText(pdf, 3)).toContain("Practical - 2");
    expect(pageText(pdf, 4)).toContain("Practical 2 - continued");
    expect(pageText(pdf, 5)).toContain("Practical 2 - continued");
    expect(pageText(pdf, 6)).toContain("Practical - 3");
    expect(pageText(pdf, 8)).toContain("Practical - 5");
    expect(pageText(pdf, 9)).toContain("Practical 5 - continued");
    expect(pageText(pdf, 10)).toContain("Practical 5 - continued");
    expect(pageText(pdf, 11)).toContain("Practical - 6");

    const docx = await Packer.toBuffer(
      buildCombinedLabManualDocx("Algorithms", "Python", manifest)
    );
    const xml = new AdmZip(Buffer.from(docx)).readAsText("word/document.xml");
    for (let practicalNumber = 1; practicalNumber <= 10; practicalNumber++) {
      expect(xml).toContain(`Practical - ${practicalNumber}`);
      expect(xml).toContain(`Original practical ${practicalNumber}`);
    }
    expect(xml).toContain("Reserved for manual completion");
    expect(xml).not.toContain("secret-provider-id");
  });

  it("retries and manually completes the same slots without renumbering", () => {
    const retryResult: PracticalResult = { aim: "Retry succeeded", code: "print(2)" };
    const retried = buildBulkManifest<PracticalResult>({
      requested,
      generated: [...generated, { practicalNumber: 2, result: retryResult }],
      failed: failures,
      reservation,
      estimateReservedPages
    });
    expect(retried[1]).toMatchObject({ practicalNumber: 2, status: "generated", result: retryResult });

    const draft = { ...emptyManualDraft("Original practical 5"), output: "manual output" };
    const manualResult = programmingResultFromManualDraft(
      "Original practical 5",
      draft,
      ["output"]
    );
    const completed = buildBulkManifest<PracticalResult>({
      requested,
      generated,
      failed: failures,
      manual: [{ practicalNumber: 5, result: manualResult }],
      reservation,
      estimateReservedPages
    });
    expect(completed[4]).toMatchObject({ practicalNumber: 5, status: "manual" });
    expect(completed[4].originalTitleOrAim).toBe("Original practical 5");
    expect(manualResult.outputVerification).toEqual({
      status: "unverified",
      engine: "manual",
      note: "Manually supplied output — not runtime verified."
    });
  });

  it("recalculates downstream starts when a 3-page reservation becomes a 4-page manual", () => {
    const compactReservation = {
      sections: ["aim", "theory"],
      environment: "terminal" as const,
      hasFigures: false
    };
    const base: BulkManifestItem<PracticalResult>[] = [
      {
        practicalNumber: 1,
        originalTitleOrAim: "One",
        status: "generated",
        result: { aim: "One" },
        reservedPageCount: 0,
        reservation: compactReservation
      },
      {
        practicalNumber: 2,
        originalTitleOrAim: "Two",
        status: "failed",
        failureReason: "Request timed out.",
        reservedPageCount: 3,
        reservation: compactReservation
      },
      {
        practicalNumber: 3,
        originalTitleOrAim: "Three",
        status: "generated",
        result: { aim: "Three" },
        reservedPageCount: 0,
        reservation: compactReservation
      }
    ];
    const before = planBulkPages({
      manifest: base,
      firstBodyPage: 1,
      measuredPageCounts: new Map([[1, 3], [3, 4]])
    });
    expect(before.map((item) => [item.practicalNumber, item.startPage, item.pageCount])).toEqual([
      [1, 1, 3],
      [2, 4, 3],
      [3, 7, 4]
    ]);

    const after = planBulkPages({
      manifest: base.map((item) =>
        item.practicalNumber === 2
          ? { ...item, status: "manual" as const, result: { aim: "Two completed" } }
          : item
      ),
      firstBodyPage: 1,
      measuredPageCounts: new Map([[1, 3], [2, 4], [3, 4]])
    });
    expect(after[2].startPage).toBe(8);
    expect(after[2].startPage - before[2].startPage).toBe(1);
  });

  it("preserves failed slots in General Lab PDF and DOCX exports too", async () => {
    const manifest = buildBulkManifest<GeneralPracticalResult>({
      requested: [
        { number: 1, title: "Titration" },
        { number: 2, title: "Microscopy" },
        { number: 3, title: "Water analysis" }
      ],
      generated: [
        { practicalNumber: 1, result: { sections: [{ title: "Aim", content: "Titrate." }] } },
        { practicalNumber: 3, result: { sections: [{ title: "Aim", content: "Analyze." }] } }
      ],
      failed: [{ number: 2, error: "provider quota internal-account-42" }],
      reservation: { sections: ["Aim", "Theory", "Procedure", "Result"] },
      estimateReservedPages
    });

    const pdf = buildCombinedGeneralManualPdf("Chemistry", "Science", manifest);
    expect(pdf.output()).toContain("2. Microscopy");
    expect(pdf.output()).toContain("Reserved for manual completion");
    expect(pdf.output()).not.toContain("internal-account-42");

    const buffer = await Packer.toBuffer(
      buildCombinedGeneralManualDocx("Chemistry", "Science", manifest)
    );
    const xml = new AdmZip(Buffer.from(buffer)).readAsText("word/document.xml");
    expect(xml).toContain("Practical - 2");
    expect(xml).toContain("2. Microscopy");
    expect(xml).toContain("Reserved for manual completion");
    expect(xml).not.toContain("internal-account-42");
  });
});
