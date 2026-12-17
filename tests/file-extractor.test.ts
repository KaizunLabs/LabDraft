import { describe, expect, it } from "vitest";
import AdmZip from "adm-zip";
import { Document, Packer, Paragraph } from "docx";
import ExcelJS from "exceljs";
import jsPDF from "jspdf";
import { extractTextFromFile } from "@/lib/file-extractor";

describe("extractTextFromFile", () => {
  it("returns plain text files as-is", async () => {
    const text = await extractTextFromFile(Buffer.from("hello world"), "notes.txt");
    expect(text).toBe("hello world");
  });

  it("returns CSV files as text", async () => {
    const csv = "number,aim\n1,Implement stack\n2,Implement queue\n";
    const text = await extractTextFromFile(Buffer.from(csv), "aims.csv");
    expect(text).toContain("Implement stack");
    expect(text).toContain("Implement queue");
  });

  it("extracts visible text from RTF and drops control words", async () => {
    const rtf =
      "{\\rtf1\\ansi{\\fonttbl{\\f0 Times New Roman;}}\\f0\\fs24 Practical 1: sort an array\\par Practical 2: search a list}";
    const text = await extractTextFromFile(Buffer.from(rtf, "ascii"), "aims.rtf");
    expect(text).toContain("Practical 1: sort an array");
    expect(text).toContain("Practical 2: search a list");
    expect(text).not.toContain("\\fs24");
    expect(text).not.toContain("Times New Roman");
  });

  it("extracts text from a real PDF", async () => {
    // A real jsPDF-built document, not a mock — exercises the actual unpdf
    // extraction path used in production.
    const doc = new jsPDF({ unit: "pt", format: "a4" });
    doc.text("Practical 1: implement a binary search tree.", 40, 60);
    doc.addPage();
    doc.text("Practical 2: implement a hash map with chaining.", 40, 60);
    const buffer = Buffer.from(doc.output("arraybuffer"));

    const text = await extractTextFromFile(buffer, "aims.pdf");
    expect(text).toContain("Practical 1: implement a binary search tree.");
    expect(text).toContain("Practical 2: implement a hash map with chaining.");
  });

  it("extracts slide text from PPTX in slide order", async () => {
    const zip = new AdmZip();
    const slide = (body: string) =>
      `<?xml version="1.0"?><p:sld><p:txBody><a:p><a:r><a:t>${body}</a:t></a:r></a:p></p:txBody></p:sld>`;
    zip.addFile("ppt/slides/slide2.xml", Buffer.from(slide("Practical 2: queues")));
    zip.addFile("ppt/slides/slide1.xml", Buffer.from(slide("Practical 1: stacks")));
    const text = await extractTextFromFile(zip.toBuffer(), "aims.pptx");
    expect(text.indexOf("Practical 1: stacks")).toBeGreaterThanOrEqual(0);
    expect(text.indexOf("Practical 1: stacks")).toBeLessThan(text.indexOf("Practical 2: queues"));
  });

  it("extracts text from a valid DOCX after the archive preflight", async () => {
    const document = new Document({
      sections: [{ children: [new Paragraph("Practical 1: implement a queue.")] }]
    });
    const buffer = await Packer.toBuffer(document);
    expect(await extractTextFromFile(buffer, "aims.docx")).toContain("Practical 1: implement a queue.");
  });

  it("extracts cell values from a valid XLSX after the archive preflight", async () => {
    const workbook = new ExcelJS.Workbook();
    workbook.addWorksheet("First").addRow(["Implement a queue", 42]);
    workbook.addWorksheet("Second").addRow(["Implement a stack"]);

    const text = await extractTextFromFile(Buffer.from(await workbook.xlsx.writeBuffer()), "aims.xlsx");
    expect(text).toContain("Implement a queue");
    expect(text).toContain("42");
    expect(text).toContain("Implement a stack");
  });

  it("rejects unsupported extensions", async () => {
    await expect(extractTextFromFile(Buffer.from("x"), "malware.exe")).rejects.toThrow(
      /Unsupported file type/
    );
  });

  it("extracts printable strings from legacy binary formats", async () => {
    const buffer = Buffer.concat([
      Buffer.from([0x00, 0x01, 0x02]),
      Buffer.from("Practical 1: implement a linked list"),
      Buffer.from([0x00, 0x00])
    ]);
    const text = await extractTextFromFile(buffer, "old.doc");
    expect(text).toContain("Practical 1: implement a linked list");
  });

  it("rejects zip archives that inflate past the decompression cap", async () => {
    // 25 MB of zeros compresses to a few KB — a classic small-bomb shape.
    const zip = new AdmZip();
    zip.addFile("ppt/slides/slide1.xml", Buffer.alloc(25 * 1024 * 1024, 0x20));
    await expect(extractTextFromFile(zip.toBuffer(), "bomb.pptx")).rejects.toThrow(
      /expands too large/
    );
  });

  it("rejects xlsx archives that inflate past the decompression cap", async () => {
    const zip = new AdmZip();
    zip.addFile("xl/worksheets/sheet1.xml", Buffer.alloc(25 * 1024 * 1024, 0x20));
    await expect(extractTextFromFile(zip.toBuffer(), "bomb.xlsx")).rejects.toThrow(
      /expands too large/
    );
  });

  it("rejects docx archives that inflate past the decompression cap", async () => {
    const zip = new AdmZip();
    zip.addFile("word/document.xml", Buffer.alloc(25 * 1024 * 1024, 0x20));
    await expect(extractTextFromFile(zip.toBuffer(), "bomb.docx")).rejects.toThrow(
      /expands too large/
    );
  });

  it("rejects odt archives that inflate past the decompression cap", async () => {
    const zip = new AdmZip();
    zip.addFile("content.xml", Buffer.alloc(25 * 1024 * 1024, 0x20));
    await expect(extractTextFromFile(zip.toBuffer(), "bomb.odt")).rejects.toThrow(
      /expands too large/
    );
  });

  it("handles pathological RTF group nesting in linear time", async () => {
    // The old nested-group regex backtracked explosively on unclosed groups.
    const hostile = "{\\rtf1" + "{\\pict".repeat(20_000) + " x".repeat(20_000);
    const started = Date.now();
    const text = await extractTextFromFile(Buffer.from(hostile, "ascii"), "hostile.rtf");
    expect(Date.now() - started).toBeLessThan(2_000);
    expect(typeof text).toBe("string");
  });

  it("still drops nested skip-groups but keeps surrounding RTF text", async () => {
    const rtf =
      "{\\rtf1\\ansi{\\stylesheet{\\s1 Heading{\\s2 Nested;};}}before\\par{\\pict binaryjunk}after}";
    const text = await extractTextFromFile(Buffer.from(rtf, "ascii"), "nested.rtf");
    expect(text).toContain("before");
    expect(text).toContain("after");
    expect(text).not.toContain("Nested");
    expect(text).not.toContain("binaryjunk");
  });
});
