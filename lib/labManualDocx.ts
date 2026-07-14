import {
  AlignmentType,
  Document,
  HeadingLevel,
  Packer,
  PageBreak,
  Paragraph,
  ShadingType,
  TextRun
} from "docx";
import type { PracticalLanguage, PracticalResult } from "@/lib/ai-types";

const MONO_FONT = "Courier New";
const BODY_FONT = "Times New Roman";

function sectionLabel(text: string): Paragraph {
  return new Paragraph({
    spacing: { before: 240, after: 100 },
    children: [new TextRun({ text, bold: true, size: 26, font: BODY_FONT })]
  });
}

function bodyParagraphs(text: string): Paragraph[] {
  const blocks = text.trim().split(/\r?\n/);
  if (blocks.length === 0) return [bodyParagraph("—")];
  return blocks.map((line) => bodyParagraph(line));
}

function bodyParagraph(text: string): Paragraph {
  return new Paragraph({
    spacing: { after: 60 },
    children: [new TextRun({ text, size: 24, font: BODY_FONT })]
  });
}

function monoParagraphs(text: string, shaded: boolean): Paragraph[] {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  return lines.map(
    (line) =>
      new Paragraph({
        shading: shaded
          ? { type: ShadingType.CLEAR, fill: "F5F6F8" }
          : undefined,
        spacing: { after: 0 },
        children: [new TextRun({ text: line || " ", size: 20, font: MONO_FONT })]
      })
  );
}

function practicalChildren(
  subject: string,
  practicalNumber: number,
  language: PracticalLanguage,
  result: PracticalResult
): Paragraph[] {
  const setNum = String(practicalNumber).padStart(2, "0");
  const aimText = (result.aim ?? "").trim();
  const children: Paragraph[] = [
    new Paragraph({
      spacing: { after: 100 },
      children: [
        new TextRun({ text: `SET: ${setNum}`, bold: true, size: 22, font: BODY_FONT }),
        new TextRun({ text: `\t${subject.trim()}`, bold: true, size: 22, font: BODY_FONT })
      ]
    }),
    new Paragraph({
      heading: HeadingLevel.HEADING_1,
      spacing: { after: 160 },
      children: [
        new TextRun({
          text: aimText ? `${practicalNumber}. ${aimText}` : `${practicalNumber}.`,
          bold: true,
          size: 28,
          font: BODY_FONT,
          color: "000000"
        })
      ]
    })
  ];

  if (aimText) {
    children.push(sectionLabel("Aim"), ...bodyParagraphs(aimText));
  }
  if (result.theory?.trim()) {
    children.push(sectionLabel("Theory"), ...bodyParagraphs(result.theory.trim()));
  }
  if (result.algorithm?.trim()) {
    children.push(sectionLabel("Algorithm"), ...bodyParagraphs(result.algorithm.trim()));
  }
  if (result.code?.trim()) {
    children.push(sectionLabel("Code"), ...monoParagraphs(result.code.trim(), true));
  }
  if (result.expectedOutput?.trim()) {
    children.push(
      sectionLabel(`Output (${language})`),
      ...monoParagraphs(result.expectedOutput.trim(), true)
    );
  }
  if (result.conclusion?.trim()) {
    children.push(sectionLabel("Conclusion"), ...bodyParagraphs(result.conclusion.trim()));
  }

  return children;
}

function coverChildren(subject: string, language: PracticalLanguage, count: number): Paragraph[] {
  return [
    new Paragraph({ spacing: { before: 2400 }, children: [] }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 300 },
      children: [new TextRun({ text: "LAB MANUAL", bold: true, size: 60, font: BODY_FONT })]
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 200 },
      children: [new TextRun({ text: subject.trim() || "—", bold: true, size: 40, font: BODY_FONT })]
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [
        new TextRun({
          text: `Language: ${language}   •   ${count} Practical${count !== 1 ? "s" : ""}`,
          size: 24,
          font: BODY_FONT
        })
      ]
    }),
    new Paragraph({ children: [new PageBreak()] })
  ];
}

export function buildSinglePracticalDocx(
  subject: string,
  practicalNumber: number,
  result: PracticalResult,
  language: PracticalLanguage = "Python"
): Document {
  return new Document({
    sections: [{ children: practicalChildren(subject, practicalNumber, language, result) }]
  });
}

export function buildCombinedLabManualDocx(
  subject: string,
  language: PracticalLanguage,
  items: { practicalNumber: number; result: PracticalResult }[]
): Document {
  const children: Paragraph[] = [...coverChildren(subject, language, items.length)];
  items.forEach((item, index) => {
    children.push(...practicalChildren(subject, item.practicalNumber, language, item.result));
    if (index < items.length - 1) {
      children.push(new Paragraph({ children: [new PageBreak()] }));
    }
  });
  return new Document({ sections: [{ children }] });
}

export async function downloadDocx(doc: Document, filename: string): Promise<void> {
  const blob = await Packer.toBlob(doc);
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
