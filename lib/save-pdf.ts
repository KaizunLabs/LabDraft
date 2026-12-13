"use client";

import type { jsPDF } from "jspdf";
import { MAX_PDF_BYTES, PDF_PART_BYTES, pdfAllowancesEnabled } from "./pdf-download-config";

export async function savePdf(doc: jsPDF, filename: string): Promise<void> {
  if (pdfAllowancesEnabled) {
    // Fingerprint the document without random PDF metadata or the download timestamp.
    doc.setFileId("00000000000000000000000000000000");
    doc.setCreationDate("D:20000101000000+00'00'");
    const pdf = doc.output("blob");
    if (pdf.size > MAX_PDF_BYTES) throw new Error("This PDF is too large to verify. Try using smaller figures.");

    let receipt: string | undefined;
    for (let offset = 0; offset < pdf.size; offset += PDF_PART_BYTES) {
      const end = Math.min(offset + PDF_PART_BYTES, pdf.size);
      const final = end === pdf.size;
      const response = await fetch("/api/pdf-exports", {
        method: "POST",
        headers: {
          "Content-Type": "application/pdf",
          "X-LabDraft-PDF-Final": final ? "1" : "0",
          ...(receipt ? { "X-LabDraft-PDF-Receipt": receipt } : {})
        },
        body: pdf.slice(offset, end),
        signal: AbortSignal.timeout(30_000)
      });
      const result = await response.json().catch(() => null);
      if (!response.ok) throw new Error(result?.error ?? "Could not verify this PDF. Please try again.");
      if (final) {
        const issuedAt = new Date(result?.issuedAt);
        if (result?.allowed !== true || !/^[0-9a-f]{64}$/.test(result?.fingerprint) ||
            !Number.isFinite(issuedAt.getTime())) {
          throw new Error("Could not verify this PDF. Please try again.");
        }
        const { stampPdfDownload } = await import("./labManualPdf");
        doc.setFileId(result.fingerprint.slice(0, 32));
        doc.setCreationDate(issuedAt);
        stampPdfDownload(doc, issuedAt);
      } else {
        if (typeof result?.receipt !== "string" || !result.receipt) throw new Error("The PDF verification receipt is missing.");
        receipt = result.receipt;
      }
    }
  }
  doc.save(filename);
}
