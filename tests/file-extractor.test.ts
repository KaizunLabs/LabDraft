import { describe, expect, it } from "vitest";
import AdmZip from "adm-zip";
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
});
