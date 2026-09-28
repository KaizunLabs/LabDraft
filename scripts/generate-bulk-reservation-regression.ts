import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { Packer } from "docx";
import type { PracticalResult } from "../lib/ai-types";
import type { Branding } from "../lib/branding";
import {
  buildBulkManifest,
  type BulkReservationContext
} from "../lib/practicals/bulk-manifest";
import { estimateReservedPages } from "../lib/practicals/bulk-pagination";
import { buildCombinedLabManualDocx } from "../lib/labManualDocx";
import { buildCombinedLabManualPdf } from "../lib/labManualPdf";

const outputDirectory = resolve(process.cwd(), "output", "pdf");
const requested = Array.from({ length: 10 }, (_, index) => ({
  number: index + 1,
  aim: `Reserved-page regression practical ${index + 1}`
}));
const failedNumbers = new Set([2, 5]);
const generated = requested
  .filter((item) => !failedNumbers.has(item.number))
  .map(({ number, aim }) => ({
    practicalNumber: number,
    result: {
      title: aim,
      aim,
      theory: "A deterministic local fixture used to verify ordered partial export.",
      algorithm: "1. Preserve the original slot.\n2. Render the completed content.\n3. Keep later numbering stable.",
      code: `public class Main {\n    public static void main(String[] args) {\n        System.out.println("Practical ${number}");\n    }\n}`,
      expectedOutput: `Practical ${number}`,
      outputVerification: {
        status: "unverified",
        engine: "model",
        note: "Deterministic fixture output — not runtime verified."
      },
      conclusion: "The generated slot remains in its original manifest position."
    } satisfies PracticalResult
  }));
const reservation: BulkReservationContext = {
  sections: ["aim", "theory", "algorithm", "code", "output", "conclusion"],
  environment: "terminal",
  hasFigures: false
};
const manifest = buildBulkManifest<PracticalResult>({
  requested,
  generated,
  failed: [
    { number: 2, error: "provider 503 internal regression detail" },
    { number: 5, error: "schema validation internal regression detail" }
  ],
  reservation,
  estimateReservedPages
});

async function main() {
  mkdirSync(outputDirectory, { recursive: true });
  const branding: Branding = {
    logoDataUrl: "",
    logoW: 0,
    logoH: 0,
    logoFormat: "PNG",
    institution: "",
    rollNo: "",
    studentName: "",
    department: "",
    academicYear: "",
    submissionDate: "",
    includeCertificate: false,
    includeIndex: true
  };
  const pdf = buildCombinedLabManualPdf(
    "Bulk Manifest Reservation Regression",
    "Java",
    manifest,
    branding,
    undefined,
    "terminal"
  );
  const pdfPath = resolve(
    outputDirectory,
    "LabDraft_Bulk_Reserved_Pages_Regression_v2.0.3.pdf"
  );
  writeFileSync(pdfPath, Buffer.from(pdf.output("arraybuffer")));

  const docx = buildCombinedLabManualDocx(
    "Bulk Manifest Reservation Regression",
    "Java",
    manifest,
    branding,
    "terminal"
  );
  const docxPath = resolve(
    outputDirectory,
    "LabDraft_Bulk_Reserved_Pages_Regression_v2.0.3.docx"
  );
  writeFileSync(docxPath, await Packer.toBuffer(docx));

  process.stdout.write(
    `${pdfPath}\n${pdf.getNumberOfPages()} PDF pages\n${docxPath}\n` +
      `Slots: ${manifest.map((item) => `${item.practicalNumber}:${item.status}`).join(", ")}\n`
  );
}

void main();
