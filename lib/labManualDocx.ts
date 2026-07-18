import {
  AlignmentType,
  Document,
  Footer,
  Header,
  HeadingLevel,
  ImageRun,
  Packer,
  PageBreak,
  PageNumber,
  Paragraph,
  ShadingType,
  TabStopType,
  TextRun
} from "docx";
import type { PracticalResult } from "@/lib/ai-types";
import type { GeneralPracticalResult } from "@/lib/general-practical";
import { dataUrlToUint8Array, type Branding } from "@/lib/branding";

const MONO_FONT = "Courier New";
const BODY_FONT = "Times New Roman";

/** Rendered logo height (px) in the document header. */
const LOGO_H_PX = 60;
const LOGO_MAX_W_PX = 260;

/** docx headers repeat on every page automatically, so one Header covers the doc. */
function brandingHeader(branding?: Branding): Header | undefined {
  if (!branding?.logoDataUrl || !branding.logoW || !branding.logoH) return undefined;

  const aspect = branding.logoW / branding.logoH;
  let height = LOGO_H_PX;
  let width = Math.round(height * aspect);
  if (width > LOGO_MAX_W_PX) {
    width = LOGO_MAX_W_PX;
    height = Math.round(width / aspect);
  }

  try {
    return new Header({
      children: [
        new Paragraph({
          alignment: AlignmentType.RIGHT,
          children: [
            new ImageRun({
              data: dataUrlToUint8Array(branding.logoDataUrl),
              transformation: { width, height },
              type: branding.logoFormat === "JPEG" ? "jpg" : "png"
            })
          ]
        })
      ]
    });
  } catch {
    // A corrupt image shouldn't sink the export — just skip the header.
    return undefined;
  }
}

/** Centre of the default A4 content width (twips), for the page-number tab stop. */
const FOOTER_CENTER_TWIPS = 4513;

/**
 * Footer repeated on every page: roll no. bottom-left (omitted entirely when
 * blank) and the page number centred.
 */
function docFooter(branding?: Branding): Footer {
  const rollNo = branding?.rollNo.trim() ?? "";
  const children: TextRun[] = [];

  if (rollNo) {
    children.push(
      new TextRun({ text: `Roll/Enrollment no. - ${rollNo}`, size: 18, font: BODY_FONT })
    );
  }
  children.push(
    new TextRun({ children: ["\t", PageNumber.CURRENT], size: 18, font: BODY_FONT })
  );

  return new Footer({
    children: [
      new Paragraph({
        tabStops: [{ type: TabStopType.CENTER, position: FOOTER_CENTER_TWIPS }],
        children
      })
    ]
  });
}

/** Builds the per-section options (header/footer) shared by both export shapes. */
function sectionChrome(branding?: Branding) {
  const header = brandingHeader(branding);
  return {
    ...(header ? { headers: { default: header } } : {}),
    footers: { default: docFooter(branding) }
  };
}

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
  language: string,
  result: PracticalResult
): Paragraph[] {
  const aimText = (result.aim ?? "").trim();
  const children: Paragraph[] = [
    new Paragraph({
      spacing: { after: 100 },
      children: [
        new TextRun({
          text: `Practical - ${practicalNumber}`,
          bold: true,
          size: 22,
          font: BODY_FONT
        }),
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

function coverChildren(subject: string, language: string, count: number): Paragraph[] {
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
  language: string = "Python",
  branding?: Branding
): Document {
  return new Document({
    sections: [
      {
        ...sectionChrome(branding),
        children: practicalChildren(subject, practicalNumber, language, result)
      }
    ]
  });
}

/** General Practical body: same chrome and typography as practicalChildren,
 *  but sections come from the AI-chosen ordered list — only what exists is
 *  rendered, in order. */
function generalPracticalChildren(
  subject: string,
  practicalNumber: number,
  title: string,
  result: GeneralPracticalResult
): Paragraph[] {
  const titleText = title.trim();
  const children: Paragraph[] = [
    new Paragraph({
      spacing: { after: 100 },
      children: [
        new TextRun({
          text: `Practical - ${practicalNumber}`,
          bold: true,
          size: 22,
          font: BODY_FONT
        }),
        new TextRun({ text: `\t${subject.trim()}`, bold: true, size: 22, font: BODY_FONT })
      ]
    }),
    new Paragraph({
      heading: HeadingLevel.HEADING_1,
      spacing: { after: 160 },
      children: [
        new TextRun({
          text: titleText ? `${practicalNumber}. ${titleText}` : `${practicalNumber}.`,
          bold: true,
          size: 28,
          font: BODY_FONT,
          color: "000000"
        })
      ]
    })
  ];

  for (const section of result.sections) {
    const text = section.content.trim();
    if (!text) continue;
    children.push(sectionLabel(section.title), ...bodyParagraphs(text));
  }

  return children;
}

export function buildGeneralPracticalDocx(
  subject: string,
  practicalNumber: number,
  title: string,
  result: GeneralPracticalResult,
  branding?: Branding
): Document {
  return new Document({
    sections: [
      {
        ...sectionChrome(branding),
        children: generalPracticalChildren(subject, practicalNumber, title, result)
      }
    ]
  });
}

export function buildCombinedLabManualDocx(
  subject: string,
  language: string,
  items: { practicalNumber: number; result: PracticalResult }[],
  branding?: Branding
): Document {
  const children: Paragraph[] = [...coverChildren(subject, language, items.length)];
  items.forEach((item, index) => {
    children.push(...practicalChildren(subject, item.practicalNumber, language, item.result));
    if (index < items.length - 1) {
      children.push(new Paragraph({ children: [new PageBreak()] }));
    }
  });
  return new Document({ sections: [{ ...sectionChrome(branding), children }] });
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
