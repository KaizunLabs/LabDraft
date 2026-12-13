import { describe, expect, it } from "vitest";
import {
  buildCombinedGeneralManualPdf, buildCombinedLabManualPdfResponsive, buildGeneralPracticalPdf, buildSinglePracticalPdf,
  stampPdfDownload
} from "@/lib/labManualPdf";
import { PDF_PART_BYTES } from "@/lib/pdf-download-config";
import { hashPdfPart } from "@/lib/pdf-download-proof";
import { hasSameOrigin } from "@/lib/request-origin";
import type { jsPDF } from "jspdf";

const secret = "test-proof-secret".repeat(3);
const subject = "guest:test";

function pdfBytes(doc: jsPDF) {
  doc.setFileId("00000000000000000000000000000000");
  doc.setCreationDate("D:20000101000000+00'00'");
  return Buffer.from(doc.output("arraybuffer"));
}

describe("PDF download identity", () => {
  it("accepts the browser host when Next uses its internal hostname and checks the scheme and port", () => {
    const request = (origin: string) => new Request("http://localhost:3030/api/pdf-exports", {
      headers: { origin, host: "127.0.0.1:3030" }
    });
    expect(hasSameOrigin(request("http://127.0.0.1:3030"))).toBe(true);
    expect(hasSameOrigin(request("http://localhost:3030"))).toBe(false);
    expect(hasSameOrigin(request("http://127.0.0.1:3031"))).toBe(false);
    expect(hasSameOrigin(request("https://127.0.0.1:3030"))).toBe(false);
    expect(hasSameOrigin(request("https://other.example"))).toBe(false);
  });
  it("gives an unchanged Engineering export the same fingerprint across renders", () => {
    const make = (aim: string) => buildSinglePracticalPdf(
      "Arithmetic", 1, { aim }, "Python", undefined, undefined, "ide", undefined, "mac", false
    );
    const issue = (doc: jsPDF) => hashPdfPart(pdfBytes(doc), true, null, secret, subject);
    const first = make("Add two and two");
    const identity = issue(first);
    expect(identity).toMatchObject({ fingerprint: expect.any(String) });
    expect(issue(make("Add two and two"))).toEqual(identity);
    expect(issue(make("Subtract two from four"))).not.toEqual(identity);
    expect(first.output()).not.toContain("Made on:");
    stampPdfDownload(first, new Date("2026-12-08T12:00:00Z"));
    expect(first.output()).toContain("Made on:");
  });

  it("produces unstamped quota input for both combined exports and a single General export", async () => {
    const result = { sections: [{ title: "Aim", content: "Measure the length." }] };
    const general = { practicalNumber: 1, title: "Measure", result };
    const docs = [
      buildGeneralPracticalPdf("Physics", 1, "Measure", result, undefined, undefined, undefined, false),
      buildCombinedGeneralManualPdf("Physics", "Science", [general], undefined, undefined, false),
      await buildCombinedLabManualPdfResponsive("Arithmetic", "Python",
        [{ practicalNumber: 1, result: { aim: "Add numbers" } }], undefined, undefined,
        "ide", undefined, "mac", async () => {}, false)
    ];
    for (const doc of docs) {
      expect(doc.output()).not.toContain("Made on:");
      expect(hashPdfPart(pdfBytes(doc), true, null, secret, subject)).toMatchObject({ fingerprint: expect.any(String) });
    }
  });

  it("accepts a split EOF marker without allowing modification or cross-account continuation", () => {
    const first = Buffer.alloc(PDF_PART_BYTES, 32);
    first.write("%PDF-1.4", 0);
    first.write("%%EO", first.length - 4);
    const receipt = hashPdfPart(first, false, null, secret, subject, 10);
    if (!receipt || !("receipt" in receipt)) throw new Error("expected an intermediate receipt");
    const end = Buffer.from("F");
    expect(hashPdfPart(end, true, receipt.receipt, secret, subject, 11)).toMatchObject({ fingerprint: expect.any(String) });
    expect(hashPdfPart(end, true, receipt.receipt, secret, "guest:other", 11)).toBeNull();
    expect(hashPdfPart(end, true, receipt.receipt, secret, subject, 15 * 60 * 1000 + 11)).toBeNull();
    expect(hashPdfPart(Buffer.from("x"), true, receipt.receipt, secret, subject, 11)).toBeNull();
  });
});
