import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  HeadingLevel,
  ImageRun,
  PageBreak,
  PageNumber,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  WidthType,
  TabStopType,
  TextRun
} from "docx";
import type {
  PracticalFigure,
  PracticalResult,
  PracticalSection,
  ResolvedPracticalEnvironment,
  TerminalOs,
  TerminalStep
} from "@/lib/ai-types";
import type { GeneralPracticalResult } from "@/lib/general-practical";
import { dataUrlToUint8Array, type Branding } from "@/lib/branding";
import type { ScreenshotAsset } from "@/lib/screenshots";
import { buildExecutionDescriptor } from "@/lib/execution-contract";
import {
  normalizeAlgorithmLines,
  normalizeFigureCaption,
  normalizeProblemStatement,
  outputSectionLabel,
  practicalDisplayTitle
} from "@/lib/export-text";
import { executionPromptLines, isPromptLine, stepPromptLines } from "@/lib/terminalPrompt";
import type { BulkManifestItem } from "@/lib/practicals/bulk-manifest";

/** Attached screenshot images, keyed by lib/screenshots.ts's screenshotSlotKey
 *  (`${practicalNumber}:${stepIndex}`) — the same map the PDF exporter and
 *  the on-screen editor read from. */
export type ScreenshotMap = Record<string, ScreenshotAsset>;
export type ProgrammingCombinedDocxItem =
  | { practicalNumber: number; result: PracticalResult }
  | BulkManifestItem<PracticalResult>;
export type GeneralCombinedDocxItem =
  | { practicalNumber: number; title: string; result: GeneralPracticalResult }
  | BulkManifestItem<GeneralPracticalResult>;

const MONO_FONT = "Courier New";
const BODY_FONT = "Times New Roman";
const HEADING_FONT = "Arial";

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
    border: { bottom: { style: BorderStyle.SINGLE, size: 4, color: "B9B9B9", space: 4 } },
    children: [new TextRun({ text, bold: true, size: 26, font: HEADING_FONT })]
  });
}

function bodyParagraphs(text: string): Paragraph[] {
  return text.trim().split(/\r?\n/).map((line) => bodyParagraph(line));
}

function bodyParagraph(text: string): Paragraph {
  return new Paragraph({
    spacing: { after: 60 },
    children: [new TextRun({ text, size: 24, font: BODY_FONT })]
  });
}

/**
 * `bold` matches the PDF's code weight (see MONO_CODE_STYLE in
 * labManualPdf.ts): Courier New is a light face, and at 10pt on the shaded
 * block a listing reads faint. Courier New Bold is metric-compatible, so
 * column alignment inside the block is unaffected.
 *
 * Opt-in rather than always-on because this helper also renders the Expected
 * Output block, which is console prose rather than source and is deliberately
 * left at normal weight.
 */
function monoParagraphs(text: string, shaded: boolean, bold = false): Paragraph[] {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  return lines.map(
    (line) =>
      new Paragraph({
        shading: shaded
          ? { type: ShadingType.CLEAR, fill: "F5F6F8" }
          : undefined,
        spacing: { after: 0 },
        children: [new TextRun({ text: line || " ", size: 20, font: MONO_FONT, bold })]
      })
  );
}

const TERMINAL_BG = "1A1A1A";
const TERMINAL_PROMPT_COLOR = "FFFFFF";
const TERMINAL_TEXT_COLOR = "00FF41";

/** Dark-terminal counterpart of monoParagraphs — used for terminal-environment
 *  Output sections (see practicalChildren below) instead of the light-shaded
 *  IDE code style, which stays exactly as-is for ide/auto-as-ide practicals. */
function terminalParagraphs(lines: string[]): Paragraph[] {
  return lines.map(
    (line) =>
      new Paragraph({
        shading: { type: ShadingType.CLEAR, fill: TERMINAL_BG },
        spacing: { after: 0 },
        children: [
          new TextRun({
            text: line || " ",
            size: 20,
            font: MONO_FONT,
            color: isPromptLine(line) ? TERMINAL_PROMPT_COLOR : TERMINAL_TEXT_COLOR
          })
        ]
      })
  );
}

function terminalStepParagraphs(
  step: TerminalStep,
  environment: Exclude<ResolvedPracticalEnvironment, "ide">,
  cwd?: string,
  terminalOs: TerminalOs = "mac"
): Paragraph[] {
  const lines = [
    ...stepPromptLines(step.command, environment, false, cwd, terminalOs),
    ...step.observation.split(/\r?\n/)
  ];
  return terminalParagraphs(lines);
}

function dataTable(headers: string[], rows: string[][]): Table {
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [headers, ...rows].map((cells, rowIndex) =>
      new TableRow({
        children: cells.map((cell) =>
          new TableCell({
            children: [
              new Paragraph({
                spacing: { after: 60 },
                children: [new TextRun({ text: cell || "-", bold: rowIndex === 0, size: 19, font: BODY_FONT })]
              })
            ],
            shading: rowIndex === 0 ? { fill: "F6F1EE" } : undefined
          })
        )
      })
    )
  });
}

/** Max width kept for an embedded screenshot (docx twips-independent — this
 *  module works in points via ImageRun's pixel-equivalent sizing). Height is
 *  derived from the source aspect ratio and capped so one huge capture can't
 *  blow out a page. */
const SCREENSHOT_MAX_W_PX = 560;
const SCREENSHOT_MAX_H_PX = 360;

/** "Figure: <label>" caption, centered under an embedded screenshot. */
function screenshotCaptionParagraph(hint: string): Paragraph {
  return new Paragraph({
    spacing: { after: 120 },
    alignment: AlignmentType.CENTER,
    children: [
      new TextRun({ text: `Figure: ${normalizeFigureCaption(hint)}`, italics: true, size: 18, color: "6E6E6E", font: BODY_FONT })
    ]
  });
}

function screenshotImageParagraph(asset: ScreenshotAsset): Paragraph | null {
  const scale = Math.min(1, SCREENSHOT_MAX_W_PX / asset.width, SCREENSHOT_MAX_H_PX / asset.height);
  const width = Math.max(1, Math.round(asset.width * scale));
  const height = Math.max(1, Math.round(asset.height * scale));
  try {
    return new Paragraph({
      spacing: { before: 80, after: 120 },
      children: [
        new ImageRun({
          data: dataUrlToUint8Array(asset.dataUrl),
          transformation: { width, height },
          type: asset.format === "JPEG" ? "jpg" : "png"
        })
      ]
    });
  } catch {
    return null;
  }
}

/** Renders a terminal-environment Output section: one dark terminal block
 *  per step, each followed by its attached screenshot when available. */
function stepsParagraphs(
  steps: TerminalStep[],
  environment: Exclude<ResolvedPracticalEnvironment, "ide">,
  practicalNumber: number,
  screenshots?: ScreenshotMap,
  cwd?: string,
  terminalOs: TerminalOs = "mac"
): Paragraph[] {
  const children: Paragraph[] = [];
  steps.forEach((step, index) => {
    children.push(...terminalStepParagraphs(step, environment, cwd, terminalOs));
    if (step.screenshotHint) {
      const asset = screenshots?.[`${practicalNumber}:${index}`];
      if (asset) {
        const image = screenshotImageParagraph(asset);
        if (image) children.push(image, screenshotCaptionParagraph(step.screenshotHint));
      }
    }
  });
  return children;
}

/** Section-anchored figures for one section (see PracticalFigure). */
function figureParagraphs(
  figures: PracticalFigure[] | undefined,
  section: PracticalSection,
  practicalNumber: number,
  screenshots?: ScreenshotMap
): Paragraph[] {
  if (!figures?.length) return [];
  const children: Paragraph[] = [];
  figures.forEach((figure, index) => {
    if (figure.section !== section) return;
    const asset = screenshots?.[`${practicalNumber}:f${index}`];
    if (asset) {
      const image = screenshotImageParagraph(asset);
      if (image) children.push(image, screenshotCaptionParagraph(figure.caption));
    }
  });
  return children;
}

function executionParagraphs(
  practicalNumber: number,
  language: string,
  result: PracticalResult,
  environment: ResolvedPracticalEnvironment,
  terminalOs: TerminalOs,
  cwd?: string
): Paragraph[] {
  const execution = buildExecutionDescriptor({
    practicalNumber,
    language,
    code: result.code,
    programInputs: result.execution?.inputLines,
    environment,
    terminalOs
  });
  const lines = [
    ...executionPromptLines(execution, environment, terminalOs, false, cwd),
    ...execution.inputLines.map((line) => `> ${line}`),
    ...(result.expectedOutput?.trim()
      ? result.expectedOutput.trim().split(/\r?\n/)
      : ["(no console output)"])
  ];
  return terminalParagraphs(lines);
}

function practicalChildren(
  subject: string,
  practicalNumber: number,
  language: string,
  result: PracticalResult,
  environment: ResolvedPracticalEnvironment = "ide",
  screenshots?: ScreenshotMap,
  executionPath?: string,
  terminalOs: TerminalOs = "mac"
): (Paragraph | Table)[] {
  const problemStatement = normalizeProblemStatement(result.problemStatement ?? "");
  const aimText = (result.aim ?? "").trim();
  const children: (Paragraph | Table)[] = [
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
          text: `${practicalNumber}. ${practicalDisplayTitle(result.title, aimText)}`,
          bold: true,
          size: 28,
          font: BODY_FONT,
          color: "000000"
        })
      ]
    })
  ];

  const figuresFor = (section: PracticalSection) =>
    figureParagraphs(result.figures, section, practicalNumber, screenshots);

  if (problemStatement && problemStatement.toLowerCase() !== aimText.toLowerCase()) {
    children.push(sectionLabel("Problem Statement"), ...bodyParagraphs(problemStatement));
  }
  if (aimText && aimText.toLowerCase() !== (problemStatement || practicalDisplayTitle(result.title, aimText)).toLowerCase()) {
    children.push(sectionLabel("Aim"), ...bodyParagraphs(aimText), ...figuresFor("aim"));
  }
  if (result.theory?.trim()) {
    children.push(sectionLabel("Theory"), ...bodyParagraphs(result.theory.trim()), ...figuresFor("theory"));
  }
  if (result.algorithm?.trim()) {
    children.push(
      sectionLabel("Algorithm"),
      ...normalizeAlgorithmLines(result.algorithm).map((line) => bodyParagraph(line)),
      ...figuresFor("algorithm")
    );
  }
  if (result.assumptions?.length) {
    children.push(sectionLabel("Assumptions"), ...result.assumptions.map((text) => bodyParagraph(`- ${text}`)));
  }
  if (result.complexityAnalysis?.length) {
    children.push(
      sectionLabel("Complexity Analysis"),
      dataTable(
        ["Algorithm", "Time", "Auxiliary space", "Stored output"],
        result.complexityAnalysis.map((row) => [row.algorithm, row.time, row.auxiliarySpace, row.outputSpace])
      )
    );
  }
  if (result.testCases?.length) {
    children.push(
      sectionLabel("Test Cases (expected results)"),
      dataTable(
        ["Scenario", "Input", "Expected result", "Count"],
        result.testCases.map((testCase) => [testCase.scenario, testCase.input, testCase.expected, testCase.count ?? "-"])
      )
    );
  }
  // One labelled block per technology for a stack practical; the flat `code`
  // string, unchanged, for a single-language one.
  if (result.codeBlocks?.length) {
    for (const block of result.codeBlocks) {
      if (!block.code.trim()) continue;
      const heading = block.label
        ? `Code - ${block.technology} (${block.label})`
        : `Code - ${block.technology}`;
      children.push(sectionLabel(heading), ...monoParagraphs(block.code.trim(), true, true));
    }
    children.push(...figuresFor("code"));
  } else if (result.code?.trim()) {
    children.push(sectionLabel("Code"), ...monoParagraphs(result.code.trim(), true, true), ...figuresFor("code"));
  }
  if (result.steps && result.steps.length > 0) {
    children.push(
      sectionLabel(outputSectionLabel(false)),
      ...(result.outputVerification?.note ? [bodyParagraph(result.outputVerification.note)] : []),
      ...stepsParagraphs(
        result.steps,
        environment === "ide" ? "terminal" : environment,
        practicalNumber,
        screenshots,
        executionPath?.trim(),
        terminalOs
      ),
      ...figuresFor("output")
    );
  } else if (result.expectedOutput !== undefined) {
    children.push(
      sectionLabel(`${outputSectionLabel(result.outputVerification?.status === "verified")} (${language})`),
      ...(result.outputVerification?.note ? [bodyParagraph(result.outputVerification.note)] : []),
      ...executionParagraphs(
        practicalNumber,
        language,
        result,
        environment,
        terminalOs,
        executionPath?.trim()
      ),
      ...figuresFor("output")
    );
  }
  if (result.conclusion?.trim()) {
    children.push(
      sectionLabel("Conclusion"),
      ...bodyParagraphs(result.conclusion.trim()),
      ...figuresFor("conclusion")
    );
  }

  return children;
}

/** Shared cover page for both combined-manual builders — only the meta line
 *  differs (Language + count for Programming, Subject category + count for
 *  General), so the caller formats it and this stays a single implementation. */
function coverChildren(subject: string, metaLine: string, count: number): Paragraph[] {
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
          text: `${metaLine}   •   ${count} Practical${count !== 1 ? "s" : ""}`,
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
  branding?: Branding,
  environment: ResolvedPracticalEnvironment = "ide",
  screenshots?: ScreenshotMap,
  executionPath?: string,
  terminalOs: TerminalOs = "mac"
): Document {
  return new Document({
    sections: [
      {
        ...sectionChrome(branding),
        children: practicalChildren(
          subject,
          practicalNumber,
          language,
          result,
          environment,
          screenshots,
          executionPath,
          terminalOs
        )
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
  result: GeneralPracticalResult,
  screenshots?: ScreenshotMap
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

  result.sections.forEach((section, index) => {
    const text = section.content.trim();
    if (!text) return;
    children.push(sectionLabel(section.title), ...bodyParagraphs(text));
    // A general practical's figure travels with its section, so the slot key
    // is the section index (see GeneralPracticalSection.figure).
    if (section.figure) {
      const asset = screenshots?.[`${practicalNumber}:f${index}`];
      if (asset) {
        const image = screenshotImageParagraph(asset);
        if (image) children.push(image, screenshotCaptionParagraph(section.figure.caption));
      }
    }
  });

  return children;
}

export function buildGeneralPracticalDocx(
  subject: string,
  practicalNumber: number,
  title: string,
  result: GeneralPracticalResult,
  branding?: Branding,
  screenshots?: ScreenshotMap,
  referenceInstitution?: string
): Document {
  return new Document({
    sections: [
      {
        ...sectionChrome(branding),
        children: generalPracticalChildren(
          referenceInstitution ?? subject,
          practicalNumber,
          title,
          result,
          screenshots
        )
      }
    ]
  });
}

function isBulkManifestItem<TResult>(
  item: { practicalNumber: number } | BulkManifestItem<TResult>
): item is BulkManifestItem<TResult> {
  return "status" in item && "originalTitleOrAim" in item;
}

function normalizeProgrammingManifest(
  items: readonly ProgrammingCombinedDocxItem[],
  environment: ResolvedPracticalEnvironment
): BulkManifestItem<PracticalResult>[] {
  return items.map((item) =>
    isBulkManifestItem(item)
      ? item
      : {
          practicalNumber: item.practicalNumber,
          originalTitleOrAim: practicalDisplayTitle(item.result.title, item.result.aim),
          status: "generated",
          result: item.result,
          reservedPageCount: 0,
          reservation: {
            sections: ["aim", "theory", "algorithm", "code", "output", "conclusion"],
            environment,
            hasFigures: (item.result.figures?.length ?? 0) > 0
          }
        }
  );
}

function normalizeGeneralManifest(
  items: readonly GeneralCombinedDocxItem[]
): BulkManifestItem<GeneralPracticalResult>[] {
  return items.map((item) =>
    isBulkManifestItem(item)
      ? item
      : {
          practicalNumber: item.practicalNumber,
          originalTitleOrAim: item.title,
          status: "generated",
          result: item.result,
          reservedPageCount: 0,
          reservation: {
            sections: item.result.sections.map((section) => section.title),
            hasFigures: item.result.sections.some((section) => Boolean(section.figure))
          }
        }
  );
}

function reservedPracticalChildren(
  subject: string,
  item: BulkManifestItem<unknown>
): Paragraph[] {
  const pageCount = Math.max(1, item.reservedPageCount);
  const children: Paragraph[] = [
    new Paragraph({
      spacing: { after: 100 },
      children: [
        new TextRun({
          text: `Practical - ${item.practicalNumber}`,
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
          text: `${item.practicalNumber}. ${item.originalTitleOrAim}`,
          bold: true,
          size: 28,
          font: BODY_FONT,
          color: "000000"
        })
      ]
    }),
    sectionLabel("Aim"),
    ...bodyParagraphs(item.originalTitleOrAim),
    sectionLabel("Generation Status"),
    bodyParagraph("This practical could not be generated automatically."),
    new Paragraph({
      children: [
        new TextRun({
          text: "Reserved for manual completion",
          italics: true,
          size: 22,
          font: BODY_FONT
        })
      ]
    })
  ];
  for (let page = 1; page < pageCount; page++) {
    children.push(
      new Paragraph({ children: [new PageBreak()] }),
      new Paragraph({
        children: [
          new TextRun({
            text: `Practical ${item.practicalNumber} — continued`,
            bold: true,
            size: 24,
            font: BODY_FONT
          })
        ]
      }),
      new Paragraph({
        children: [
          new TextRun({
            text: "Reserved for manual completion",
            italics: true,
            size: 22,
            font: BODY_FONT
          })
        ]
      })
    );
  }
  return children;
}

export function buildCombinedLabManualDocx(
  subject: string,
  language: string,
  items: readonly ProgrammingCombinedDocxItem[],
  branding?: Branding,
  environment: ResolvedPracticalEnvironment = "ide",
  screenshots?: ScreenshotMap,
  executionPath?: string,
  terminalOs: TerminalOs = "mac"
): Document {
  const manifest = normalizeProgrammingManifest(items, environment);
  const children: (Paragraph | Table)[] = [
    ...coverChildren(subject, `Language: ${language}`, manifest.length)
  ];
  manifest.forEach((item, index) => {
    if (item.result && (item.status === "generated" || item.status === "manual")) {
      const result = { ...item.result, title: item.originalTitleOrAim };
      children.push(
        ...practicalChildren(
          subject,
          item.practicalNumber,
          language,
          result,
          environment,
          screenshots,
          executionPath,
          terminalOs
        )
      );
    } else {
      children.push(...reservedPracticalChildren(subject, item));
    }
    if (index < manifest.length - 1) {
      children.push(new Paragraph({ children: [new PageBreak()] }));
    }
  });
  return new Document({ sections: [{ ...sectionChrome(branding), children }] });
}

/** General-lab counterpart of buildCombinedLabManualDocx — same cover +
 *  page-break-between-practicals structure, built from generalPracticalChildren
 *  instead of practicalChildren. `categoryLabel` (e.g. "Computer Engineering")
 *  fills the cover's meta line in place of a programming language. */
export function buildCombinedGeneralManualDocx(
  subject: string,
  categoryLabel: string,
  items: readonly GeneralCombinedDocxItem[],
  branding?: Branding,
  screenshots?: ScreenshotMap
): Document {
  const manifest = normalizeGeneralManifest(items);
  const children: Paragraph[] = [
    ...coverChildren(subject, `Subject category: ${categoryLabel}`, manifest.length)
  ];
  manifest.forEach((item, index) => {
    if (item.result && (item.status === "generated" || item.status === "manual")) {
      children.push(
        ...generalPracticalChildren(
          subject,
          item.practicalNumber,
          item.originalTitleOrAim,
          item.result,
          screenshots
        )
      );
    } else {
      children.push(...reservedPracticalChildren(subject, item));
    }
    if (index < manifest.length - 1) {
      children.push(new Paragraph({ children: [new PageBreak()] }));
    }
  });
  return new Document({ sections: [{ ...sectionChrome(branding), children }] });
}

