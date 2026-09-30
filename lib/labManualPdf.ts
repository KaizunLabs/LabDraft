import { jsPDF } from "jspdf";
import { ENVIRONMENT_LABELS } from "@/lib/ai-types";
import type {
  PracticalFigure,
  PracticalResult,
  PracticalSection,
  ResolvedPracticalEnvironment,
  TerminalOs,
  TerminalStep
} from "@/lib/ai-types";
import type { GeneralPracticalResult } from "@/lib/general-practical";
import type { Branding } from "@/lib/branding";
import type { ScreenshotAsset } from "@/lib/screenshots";
import type { BulkManifestItem } from "@/lib/practicals/bulk-manifest";
import { planBulkPages } from "@/lib/practicals/bulk-pagination";
import { buildExecutionDescriptor } from "@/lib/execution-contract";
import {
  normalizeAlgorithmLines,
  normalizeFigureCaption,
  normalizePdfText,
  normalizeProblemStatement,
  outputSectionLabel,
  practicalDisplayTitle
} from "@/lib/export-text";
import {
  executionPromptLines,
  isPromptLine,
  stepPromptLines
} from "@/lib/terminalPrompt";

/** Resolved rendering environment — "auto" is always resolved away by the
 *  caller (see lib/ai-types.ts's resolveEffectiveEnvironment) before it
 *  reaches these builders, so this module only ever sees a concrete choice. */
export type PdfEnvironment = ResolvedPracticalEnvironment;

/** Attached screenshot images, keyed by lib/screenshots.ts's screenshotSlotKey
 *  (`${practicalNumber}:${stepIndex}`) — the same map the on-screen editor
 *  and DOCX export read from, so what's attached is what gets embedded. */
export type ScreenshotMap = Record<string, ScreenshotAsset>;

export type ProgrammingCombinedItem =
  | { practicalNumber: number; result: PracticalResult }
  | BulkManifestItem<PracticalResult>;
export type GeneralCombinedItem =
  | { practicalNumber: number; title: string; result: GeneralPracticalResult }
  | BulkManifestItem<GeneralPracticalResult>;

/** A4 pt @ 72 dpi */
const A4_W = 595.28;
const A4_H = 841.89;

/** Space outside the black border for page edge + footer number */
const OUTER = 40;
const FOOTER_H = 32;
const INNER_PAD = 16;

/** Body / headings: Times (closest built-in to Times New Roman / Georgia) */
const FONT_SERIF = "times";
const FONT_SANS = "helvetica";
const FONT_MONO = "courier";

/**
 * Weight for CODE specifically.
 *
 * Base-14 Courier is a light typewriter face: at 9pt, black on the near-white
 * code box, its thin stems leave very little ink and the listing reads faint.
 * Courier-Bold fixes that at zero cost — it is also base-14, so nothing is
 * embedded and the PDF does not grow by a single byte.
 *
 * Safe because the two weights are metric-compatible (600/1000 em advance for
 * every glyph in both), so wrap arithmetic and column alignment are unchanged.
 * That is not assumed — see tests/pdfCodeFont.test.ts, which asserts identical
 * advances and an identical wrap width, so a future jsPDF that changed its
 * base-14 metrics would fail loudly rather than silently reflow every listing.
 *
 * Deliberately scoped to code. The terminal session block below stays at
 * normal weight: it is light-on-dark, where thin strokes are already legible,
 * and bolding a whole transcript reads as shouting.
 */
const MONO_CODE_STYLE = "bold";

/** App accent (terracotta coral, --ld-accent) — used sparingly on the
 *  certificate/index front matter so it matches the site theme. */
const ACCENT: [number, number, number] = [179, 77, 52];
const TABLE_BORDER: [number, number, number] = [218, 220, 224];
const TABLE_ZEBRA: [number, number, number] = [248, 249, 250];

/** Header logo sits in the top margin (above the border), right-aligned. */
const LOGO_MAX_H = 34;
const LOGO_MAX_W = 170;

type ContentBox = {
  borderX: number;
  borderY: number;
  borderW: number;
  borderH: number;
  innerLeft: number;
  innerTop: number;
  innerRight: number;
  innerBottom: number;
  innerWidth: number;
};

function getContentBox(pageW: number, pageH: number): ContentBox {
  const borderX = OUTER;
  const borderY = OUTER;
  const borderW = pageW - 2 * OUTER;
  const borderH = pageH - 2 * OUTER - FOOTER_H;
  const innerLeft = borderX + INNER_PAD;
  const innerTop = borderY + INNER_PAD + 6;
  const innerRight = borderX + borderW - INNER_PAD;
  const innerBottom = borderY + borderH - INNER_PAD;
  return {
    borderX,
    borderY,
    borderW,
    borderH,
    innerLeft,
    innerTop,
    innerRight,
    innerBottom,
    innerWidth: innerRight - innerLeft
  };
}

/** "Picture frame" border: an outer rect, then an inset rect `gap` in from
 *  it. Reserved for the document's most visually prominent borders — the
 *  page border and the Index table frame. Internal rule lines (table row/
 *  column separators) stay single-line. */
function drawDoubleBorder(
  doc: jsPDF,
  x: number,
  y: number,
  w: number,
  h: number,
  outerWidth = 1.2,
  innerWidth = 0.6,
  gap = 2
) {
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(outerWidth);
  doc.rect(x, y, w, h, "S");
  doc.setLineWidth(innerWidth);
  doc.rect(x + gap, y + gap, w - 2 * gap, h - 2 * gap, "S");
}

function drawPageBorder(doc: jsPDF, box: ContentBox) {
  drawDoubleBorder(doc, box.borderX, box.borderY, box.borderW, box.borderH);
}

function buildTerminalSession(
  practicalNumber: number,
  language: string,
  output: string,
  result: PracticalResult,
  environment: PdfEnvironment,
  terminalOs: TerminalOs,
  cwd?: string
): string {
  const execution = buildExecutionDescriptor({
    practicalNumber,
    language,
    code: result.code,
    programInputs: result.execution?.inputLines,
    environment,
    terminalOs
  });
  const promptLines = executionPromptLines(execution, environment, terminalOs, true, cwd);
  const body = output.trim() || "(no console output)";
  const inputLines = execution.inputLines.map((line) => `> ${line}`);
  return [...promptLines, ...inputLines, body].join("\n");
}

/** Exported for direct unit testing of the pagination decision logic below —
 *  not part of the module's public rendering API. */
export type LayoutCtx = {
  doc: jsPDF;
  box: ContentBox;
  pageH: number;
  pageW: number;
};

function addPageWithBorder(ctx: LayoutCtx): number {
  ctx.doc.addPage();
  drawPageBorder(ctx.doc, ctx.box);
  return ctx.box.innerTop;
}

/** Draw wrapped Times body; returns next y. Adds pages + border as needed. */
function drawWrappedSerif(
  ctx: LayoutCtx,
  text: string,
  x: number,
  y: number,
  maxW: number,
  fontSize: number,
  lineHeight: number,
  weight: "normal" | "bold" = "normal"
): number {
  ctx.doc.setFont(FONT_SERIF, weight);
  ctx.doc.setFontSize(fontSize);
  ctx.doc.setTextColor(0, 0, 0);
  const lines = ctx.doc.splitTextToSize(normalizePdfText(text), maxW) as string[];
  for (const line of lines) {
    if (y + lineHeight > ctx.box.innerBottom) {
      y = addPageWithBorder(ctx);
      ctx.doc.setFont(FONT_SERIF, weight);
      ctx.doc.setFontSize(fontSize);
      ctx.doc.setTextColor(0, 0, 0);
    }
    ctx.doc.text(line, x, y, { maxWidth: maxW });
    y += lineHeight;
  }
  return y;
}

function drawDataTable(ctx: LayoutCtx, headers: string[], rows: string[][], fractions: number[], y: number): number {
  const lineH = 11;
  const pad = 7;
  const widths = fractions.map((fraction) => ctx.box.innerWidth * fraction);
  const xPositions = [ctx.box.innerLeft];
  widths.forEach((width) => xPositions.push(xPositions[xPositions.length - 1] + width));

  const wrappedRow = (cells: string[], header: boolean) => {
    ctx.doc.setFont(FONT_SERIF, header ? "bold" : "normal");
    ctx.doc.setFontSize(header ? 9 : 8.5);
    const lines = cells.map((cell, index) =>
      ctx.doc.splitTextToSize(normalizePdfText(cell || "-"), widths[index] - pad * 2) as string[]
    );
    return { lines, height: Math.max(...lines.map((entry) => entry.length)) * lineH + pad * 2 };
  };

  const drawRow = (cells: string[], header: boolean, rowY: number): number => {
    const row = wrappedRow(cells, header);
    ctx.doc.setFillColor(header ? 246 : 255, header ? 241 : 255, header ? 238 : 255);
    ctx.doc.setDrawColor(TABLE_BORDER[0], TABLE_BORDER[1], TABLE_BORDER[2]);
    ctx.doc.rect(ctx.box.innerLeft, rowY, ctx.box.innerWidth, row.height, "FD");
    xPositions.slice(1, -1).forEach((x) => ctx.doc.line(x, rowY, x, rowY + row.height));
    ctx.doc.setTextColor(0, 0, 0);
    row.lines.forEach((lines, index) => {
      lines.forEach((line, lineIndex) => {
        ctx.doc.text(line, xPositions[index] + pad, rowY + pad + 8 + lineIndex * lineH);
      });
    });
    return rowY + row.height;
  };

  y = ensureSectionFits(ctx, y, wrappedRow(headers, true).height + wrappedRow(rows[0], false).height);
  y = drawRow(headers, true, y);
  for (const row of rows) {
    const height = wrappedRow(row, false).height;
    if (y + height > ctx.box.innerBottom) {
      y = addPageWithBorder(ctx) + 8;
      y = drawRow(headers, true, y);
    }
    y = drawRow(row, false, y);
  }
  return y + 18;
}

function drawSectionLabel(ctx: LayoutCtx, label: string, y: number): number {
  ctx.doc.setFont(FONT_SANS, "bold");
  ctx.doc.setFontSize(12.5);
  ctx.doc.setTextColor(0, 0, 0);
  if (y + 20 > ctx.box.innerBottom) y = addPageWithBorder(ctx);
  ctx.doc.text(normalizePdfText(label), ctx.box.innerLeft, y);
  ctx.doc.setDrawColor(185, 185, 185);
  ctx.doc.setLineWidth(0.45);
  ctx.doc.line(ctx.box.innerLeft, y + 4, ctx.box.innerRight, y + 4);
  return y + 18;
}

/** Vertical space a drawSectionLabel call consumes — matches its own "y + 18". */
const SECTION_HEADING_H = 18;

/**
 * Keeps a section's heading together with its content. This PDF has no CSS or
 * HTML layer — jsPDF draws text and shapes directly onto a page canvas, so
 * `break-inside: avoid` / `page-break-inside: avoid` cannot be applied
 * literally. This is the equivalent decision made by hand: if the section
 * (heading + content) doesn't fit in what's left on the current page, but
 * fits entirely within one full fresh page, break to a new page first so the
 * whole thing lands together — instead of stranding the heading (or a couple
 * of lines) alone at the bottom of the current page. When a section is
 * genuinely taller than one full page, forcing a break can't help either way,
 * so it's left where it is and the section's own internal pagination (already
 * required for arbitrarily long code/output) takes over — the same way a
 * browser's break-inside: avoid degrades to a normal break once content can't
 * fit on any single page.
 */
export function ensureSectionFits(ctx: LayoutCtx, y: number, sectionHeight: number): number {
  const pageHeight = ctx.box.innerBottom - ctx.box.innerTop;
  const remaining = ctx.box.innerBottom - y;
  if (sectionHeight <= remaining) return y;
  if (sectionHeight <= pageHeight) return addPageWithBorder(ctx);
  return y;
}

/** Width of one Courier glyph in doc units (pt). getStringUnitWidth returns
 *  em units (width / font size), so scale by font size / scaleFactor — an
 *  extra /1000 here once made the threshold ~86k chars and disabled wrapping
 *  entirely, letting lines run past the page border. */
function monoCharWidth(doc: jsPDF, monoSize: number): number {
  return (doc.getStringUnitWidth("M") * monoSize) / doc.internal.scaleFactor;
}

/** Characters a wrapped source line may break after, so a continuation starts
 *  at a token boundary instead of mid-identifier. */
const CODE_BREAK_AFTER = new Set([" ", ",", ";", "(", "[", "{", ".", "+", "&", "|"]);

/**
 * Continuation prefix for a wrapped line, chosen from the line's own comment
 * marker (if any). A wrapped `//`/`#`/`--` line-comment repeats its marker on
 * each continuation, so it still visually reads as a comment rather than a
 * naked, unmarked fragment that looks like broken code. A `/*` or `*` block-
 * comment line instead gets a plain hanging indent that aligns its text under
 * the marker, without repeating it — repeating `*` would look like a new
 * Javadoc bullet rather than a continuation of the same one. Regular code
 * keeps the existing generic 2-space hang. This only changes how a line is
 * WRAPPED for display — the underlying `code` string is never modified.
 */
/** Exported for direct unit testing — not part of the module's public API. */
export function continuationPrefixFor(leading: string, row: string): string {
  const trimmed = row.slice(leading.length);
  if (trimmed.startsWith("//")) return `${leading}// `;
  if (trimmed.startsWith("#")) return `${leading}# `;
  if (trimmed.startsWith("--")) return `${leading}-- `;
  if (trimmed.startsWith("/*")) return `${leading}   `; // aligns under "/* "
  if (trimmed.startsWith("*")) return `${leading}  `; // aligns under "* "
  return `${leading}  `;
}

/**
 * Wraps one source line that is too wide for the block. Continuations are
 * indented to the original line's indentation plus a hanging indent (comment-
 * marker-aware — see continuationPrefixFor), so a wrapped fragment stays
 * visually distinct from a real new statement and the code's block structure
 * survives. Falls back to a hard cut only for an unbreakable run (e.g. a very
 * long string literal).
 */
/** Exported for direct unit testing — not part of the module's public API. */
export function wrapCodeRow(row: string, maxChars: number): string[] {
  if (row.length <= maxChars) return [row];
  const leading = (/^[ \t]*/.exec(row) ?? [""])[0];
  const cont = continuationPrefixFor(leading, row);
  const out: string[] = [];
  let rest = row;
  let prefix = "";

  while (prefix.length + rest.length > maxChars) {
    const avail = maxChars - prefix.length;
    if (avail < 8) break;
    const window = rest.slice(0, avail);
    let cut = -1;
    // Prefer the latest break point in the back half of the window, so lines
    // stay full without splitting a token.
    for (let i = window.length - 1; i >= Math.floor(avail / 2); i--) {
      if (CODE_BREAK_AFTER.has(window[i])) {
        cut = i + 1;
        break;
      }
    }
    if (cut <= 0) cut = avail;
    out.push((prefix + rest.slice(0, cut)).trimEnd());
    rest = rest.slice(cut).replace(/^[ \t]+/, "");
    prefix = cont;
    if (!rest) return out;
  }
  out.push(prefix + rest);
  return out;
}

function wrapCodeLines(doc: jsPDF, code: string, maxW: number, monoSize: number): string[] {
  // Measured in the weight it is DRAWN in: monoCharWidth() reads whichever
  // font is currently set, so measuring in one weight and drawing in another
  // is exactly how a wrap width silently goes wrong.
  doc.setFont(FONT_MONO, MONO_CODE_STYLE);
  doc.setFontSize(monoSize);
  const out: string[] = [];
  const maxChars = Math.max(1, Math.floor(maxW / monoCharWidth(doc, monoSize)));
  // Blank lines are preserved as empty rows; indentation rides along inside
  // each row untouched, since Courier is monospaced and jsPDF emits leading
  // spaces verbatim.
  for (const row of code.split(/\r?\n/)) {
    if (row.trim() === "") {
      out.push("");
    } else {
      out.push(...wrapCodeRow(row, maxChars));
    }
  }
  return out.length > 0 ? out : ["—"];
}

/** Pure measurement mirror of the Algorithm section's draw loop (drawSectionLabel
 *  + one drawWrappedSerif call per numbered step, same font/size/line-height as
 *  the loop in drawPracticalBody) — used only to decide, before drawing
 *  anything, whether the whole section fits in the remaining page space. */
export function measureAlgorithmHeight(doc: jsPDF, algorithm: string, maxW: number): number {
  const algoLines = normalizeAlgorithmLines(algorithm);
  doc.setFont(FONT_SERIF, "normal");
  doc.setFontSize(11);
  let lines = 0;
  for (const line of algoLines) {
    lines += (doc.splitTextToSize(normalizePdfText(line), maxW) as string[]).length;
  }
  return SECTION_HEADING_H + lines * 14 + 8; // 14 = body line height, 8 = trailing spacer — must match the draw loop below
}

/** Pure measurement mirror of drawCodeBlock's single-page box height. pad/
 *  monoSize/lineH here must stay in sync with drawCodeBlock's own constants. */
export function measureCodeBlockHeight(doc: jsPDF, code: string, maxW: number): number {
  const pad = 10;
  const monoSize = 9;
  const lineH = 11;
  const lines = wrapCodeLines(doc, code, maxW - pad * 2, monoSize);
  return SECTION_HEADING_H + pad * 2 + lines.length * lineH;
}

function drawCodeBlock(ctx: LayoutCtx, code: string, y: number): number {
  const pad = 10;
  const monoSize = 9;
  const lineH = 11;
  ctx.doc.setFont(FONT_MONO, MONO_CODE_STYLE);
  ctx.doc.setFontSize(monoSize);
  const maxInner = ctx.box.innerWidth - pad * 2;
  const allLines = wrapCodeLines(ctx.doc, code, maxInner, monoSize);

  let idx = 0;
  while (idx < allLines.length) {
    // The box is pad*2 + lineH tall at minimum, so the check must reserve
    // both pads — testing only one let a one-line block overrun the page
    // border by the height of the second pad.
    if (y + pad * 2 + lineH > ctx.box.innerBottom) {
      y = addPageWithBorder(ctx);
    }
    const room = ctx.box.innerBottom - y - pad * 2;
    const maxLines = Math.max(1, Math.floor(room / lineH));
    const chunk = allLines.slice(idx, idx + maxLines);
    const boxH = pad * 2 + chunk.length * lineH;

    ctx.doc.setFillColor(248, 249, 250);
    ctx.doc.setDrawColor(218, 220, 224);
    ctx.doc.setLineWidth(0.5);
    ctx.doc.roundedRect(ctx.box.innerLeft, y, ctx.box.innerWidth, boxH, 4, 4, "FD");

    ctx.doc.setTextColor(0, 0, 0);
    ctx.doc.setFont(FONT_MONO, MONO_CODE_STYLE);
    ctx.doc.setFontSize(monoSize);
    let ty = y + pad + monoSize * 0.72;
    for (const ln of chunk) {
      ctx.doc.text(ln, ctx.box.innerLeft + pad, ty);
      ty += lineH;
    }
    y += boxH + 12;
    idx += chunk.length;
    if (idx < allLines.length) {
      y = addPageWithBorder(ctx);
      y = drawSectionLabel(ctx, "Code (continued)", y + 8);
    }
  }
  return y;
}

function wrapTerminalVisualLines(doc: jsPDF, session: string, maxW: number, monoSize: number): string[] {
  doc.setFont(FONT_MONO, "normal");
  doc.setFontSize(monoSize);
  const out: string[] = [];
  const maxChars = Math.max(1, Math.floor(maxW / monoCharWidth(doc, monoSize)));

  for (const row of normalizePdfText(session).split(/\r?\n/)) {
    const text = row.length ? row : " ";
    if (text.length <= maxChars) {
      out.push(text);
    } else {
      for (let i = 0; i < text.length; i += maxChars) {
        out.push(text.slice(i, i + maxChars));
      }
    }
  }
  return out.length > 0 ? out : [""];
}

/** Pure measurement mirror of drawTerminalBlock's single-page box height.
 *  padX/padY/barH/monoSize/lineH here must stay in sync with drawTerminalBlock's
 *  own constants. */
export function measureTerminalBlockHeight(doc: jsPDF, session: string, maxW: number): number {
  return SECTION_HEADING_H + measureTerminalBoxHeight(doc, session, maxW);
}

/** Terminal box only, without the Output section heading. */
function measureTerminalBoxHeight(doc: jsPDF, session: string, maxW: number): number {
  const padX = 10;
  const padY = 10;
  const barH = 18;
  const monoSize = 8.5;
  const lineH = 10.5;
  const lines = wrapTerminalVisualLines(doc, session, maxW - padX * 2, monoSize);
  return barH + padY * 2 + Math.max(lineH, lines.length * lineH) + 12;
}

function drawTerminalBlock(
  ctx: LayoutCtx,
  session: string,
  y: number,
  terminalOs: TerminalOs = "mac",
  environment: ResolvedPracticalEnvironment = "ide"
): number {
  const padX = 10;
  const padY = 10;
  const barH = 18;
  const monoSize = 8.5;
  const lineH = 10.5;
  const topBarColor: [number, number, number] = [45, 45, 48];
  const terminalTitle = environment === "ide"
    ? terminalOs === "windows" ? "Windows PowerShell" : "Terminal"
    : ENVIRONMENT_LABELS[environment];

  const maxTextW = ctx.box.innerWidth - padX * 2;
  const lines = wrapTerminalVisualLines(ctx.doc, session, maxTextW, monoSize);
  let lineIdx = 0;

  while (lineIdx < lines.length) {
    if (y + barH + padY * 2 + lineH > ctx.box.innerBottom) {
      y = addPageWithBorder(ctx);
    }

    const roomForBody = ctx.box.innerBottom - y - barH - padY * 2;
    const maxBodyLines = Math.max(1, Math.floor(roomForBody / lineH));
    const take = Math.min(maxBodyLines, lines.length - lineIdx);
    const chunkLines = lines.slice(lineIdx, lineIdx + take);
    lineIdx += take;

    const bodyH = Math.max(lineH, chunkLines.length * lineH);
    const boxH = barH + padY * 2 + bodyH;

    ctx.doc.setFillColor(26, 26, 26);
    ctx.doc.setDrawColor(45, 45, 48);
    ctx.doc.setLineWidth(0.5);
    ctx.doc.roundedRect(ctx.box.innerLeft, y, ctx.box.innerWidth, boxH, 4, 4, "FD");

    ctx.doc.setFillColor(topBarColor[0], topBarColor[1], topBarColor[2]);
    ctx.doc.rect(ctx.box.innerLeft, y, ctx.box.innerWidth, barH, "F");

    ctx.doc.setFont(FONT_SERIF, "normal");
    ctx.doc.setFontSize(8);
    ctx.doc.setTextColor(160, 160, 165);
    if (terminalOs === "mac") {
      const dotY = y + barH / 2 + 1;
      const dots: [number, number, number][] = [
        [237, 106, 94],
        [245, 191, 79],
        [97, 197, 98]
      ];
      let dx = ctx.box.innerLeft + 12;
      for (const [r, g, b] of dots) {
        ctx.doc.setFillColor(r, g, b);
        ctx.doc.circle(dx, dotY, 2.8, "F");
        dx += 11;
      }
      ctx.doc.text(terminalTitle, ctx.box.innerLeft + 52, y + barH - 5);
    } else {
      ctx.doc.text(terminalTitle, ctx.box.innerLeft + 10, y + barH - 5);
      ctx.doc.setFont(FONT_MONO, "normal");
      ctx.doc.text("-   []   x", ctx.box.innerRight - 54, y + barH - 5);
    }

    ctx.doc.setFont(FONT_MONO, "normal");
    ctx.doc.setFontSize(monoSize);
    let ty = y + barH + padY + monoSize * 0.75;
    for (const ln of chunkLines) {
      // Prompt/command lines render white; tool output renders terminal
      // green. Recognizes the Windows PS prompt (default/ide sessions) plus
      // every stepPromptLines variant (isPromptLine, lib/terminalPrompt.ts).
      if (/^\s*PS\s/.test(ln) || isPromptLine(ln)) ctx.doc.setTextColor(255, 255, 255);
      else ctx.doc.setTextColor(0, 255, 65);
      // No maxWidth here: lines are pre-wrapped above. Passing maxWidth made
      // jsPDF re-wrap over-long lines in place, overprinting the next line.
      ctx.doc.text(ln, ctx.box.innerLeft + padX, ty);
      ty += lineH;
    }

    y += boxH + 12;
    if (lineIdx < lines.length) {
      y = addPageWithBorder(ctx);
    }
  }

  return y;
}

/** One step's prompt + command line(s) plus its observation, as a single
 *  session-text blob for drawTerminalBlock — jsPDF's built-in Courier font
 *  can't render the real Kali prompt's box-drawing/CJK glyphs (they'd
 *  silently corrupt the rest of that line), so this always requests the
 *  ASCII-safe prompt variant; DOCX and the on-screen preview use the real one. */
function buildStepSessionText(
  step: TerminalStep,
  environment: Exclude<ResolvedPracticalEnvironment, "ide">,
  cwd?: string,
  terminalOs: TerminalOs = "mac"
): string {
  return [...stepPromptLines(step.command, environment, true, cwd, terminalOs), step.observation].join("\n");
}

const SCREENSHOT_MAX_H = 320;
const SCREENSHOT_GAP_AFTER = 12;

/** Height of the "Figure: ..." caption drawn under an embedded screenshot. */
const SCREENSHOT_CAPTION_H = 14;

/** Pure measurement mirror of drawScreenshotSlot's height (+ trailing gap). */
function measureScreenshotSlotHeight(asset: ScreenshotAsset | undefined, innerWidth: number): number {
  if (!asset) return 0;
  const scale = Math.min(1, innerWidth / asset.width);
  return Math.min(SCREENSHOT_MAX_H, asset.height * scale) + SCREENSHOT_CAPTION_H + SCREENSHOT_GAP_AFTER;
}

/**
 * Draws an attached screenshot image, scaled to fit the content width. A
 * missing or corrupt asset is omitted so exported manuals never contain
 * unfinished placeholder boxes.
 */
function drawScreenshotSlot(
  ctx: LayoutCtx,
  hint: string,
  asset: ScreenshotAsset | undefined,
  y: number
): number {
  const innerWidth = ctx.box.innerWidth;

  if (!asset) return y;

  const scale = Math.min(1, innerWidth / asset.width);
  const w = asset.width * scale;
  const h = Math.min(SCREENSHOT_MAX_H, asset.height * scale);
  const originalY = y;
  const originalPage = ctx.doc.getCurrentPageInfo().pageNumber;
  const originalPageCount = ctx.doc.getNumberOfPages();
  if (y + h + SCREENSHOT_CAPTION_H > ctx.box.innerBottom) y = addPageWithBorder(ctx);
  try {
    const x = ctx.box.innerLeft + (innerWidth - w) / 2;
    ctx.doc.addImage(asset.dataUrl, asset.format, x, y, w, h, undefined, "MEDIUM");
  } catch {
    if (ctx.doc.getNumberOfPages() > originalPageCount) {
      ctx.doc.deletePage(ctx.doc.getNumberOfPages());
      ctx.doc.setPage(originalPage);
    }
    return originalY;
  }
  ctx.doc.setFont(FONT_SERIF, "italic");
  ctx.doc.setFontSize(9);
  ctx.doc.setTextColor(110, 110, 110);
  ctx.doc.text(normalizePdfText(`Figure: ${normalizeFigureCaption(hint)}`), ctx.box.innerLeft + innerWidth / 2, y + h + 10, {
    align: "center"
  });
  ctx.doc.setTextColor(0, 0, 0);
  return y + h + SCREENSHOT_CAPTION_H + SCREENSHOT_GAP_AFTER;
}

/**
 * Draws a terminal-environment Output section as an ordered sequence of
 * "run command -> observe result" blocks, each its own dark terminal box
 * (drawTerminalBlock), followed by a screenshot slot when the step has a
 * screenshotHint. Replaces the single buildTerminalSession blob used for
 * ide/auto-as-ide practicals — see drawPracticalBody below.
 *
 * When an execution path is set, it's redrawn above every step's terminal
 * block (not just the first) — each command is its own "cd into this
 * directory, then run" moment, same as a real terminal session repeating its
 * prompt/cwd before each command.
 */
function drawStepsBlock(
  ctx: LayoutCtx,
  steps: TerminalStep[],
  environment: Exclude<ResolvedPracticalEnvironment, "ide">,
  screenshots: ScreenshotMap | undefined,
  practicalNumber: number,
  y: number,
  executionPath?: string,
  terminalOs: TerminalOs = "mac"
): number {
  const execPath = executionPath?.trim();

  for (let i = 0; i < steps.length; i++) {
    const step = steps[i];
    // The path is the prompt's working directory now, so every step's prompt
    // already carries it — no separate chip to draw or measure per step.
    const sessionText = buildStepSessionText(step, environment, execPath, terminalOs);
    const asset = screenshots?.[`${practicalNumber}:${i}`];

    const stepHeight =
      measureTerminalBoxHeight(ctx.doc, sessionText, ctx.box.innerWidth) +
      (step.screenshotHint && asset ? measureScreenshotSlotHeight(asset, ctx.box.innerWidth) : 0);
    y = ensureSectionFits(ctx, y, stepHeight);

    y = drawTerminalBlock(ctx, sessionText, y, terminalOs, environment);
    if (step.screenshotHint && asset) {
      y = drawScreenshotSlot(ctx, step.screenshotHint, asset, y);
    }
  }
  return y;
}

/**
 * Draws the section-anchored figures for one section (see PracticalFigure).
 * Reuses drawScreenshotSlot verbatim, so an attached figure and an attached
 * step screenshot are laid out, captioned, and paginated identically.
 */
function drawFiguresForSection(
  ctx: LayoutCtx,
  figures: PracticalFigure[] | undefined,
  section: PracticalSection,
  practicalNumber: number,
  screenshots: ScreenshotMap | undefined,
  y: number
): number {
  if (!figures?.length) return y;
  const matchingFigures = figures
    .map((figure, index) => ({ figure, index }))
    .filter(({ figure }) => figure.section === section);
  matchingFigures.forEach(({ figure, index }, matchingIndex) => {
    const asset = screenshots?.[`${practicalNumber}:f${index}`];
    if (!asset) return;
    if (section === "algorithm" && matchingIndex > 0) y = addPageWithBorder(ctx);
    y = ensureSectionFits(ctx, y, measureScreenshotSlotHeight(asset, ctx.box.innerWidth));
    y = drawScreenshotSlot(ctx, figure.caption, asset, y);
  });
  return y;
}

function drawPracticalBody(
  ctx: LayoutCtx,
  practicalNumber: number,
  practicalLabel: string,
  language: string,
  result: PracticalResult,
  subject?: string,
  executionPath?: string,
  environment: PdfEnvironment = "ide",
  screenshots?: ScreenshotMap,
  terminalOs: TerminalOs = "mac"
): void {
  let y = ctx.box.innerTop + 8;

  ctx.doc.setFont(FONT_SERIF, "bold");
  ctx.doc.setFontSize(11);
  ctx.doc.setTextColor(0, 0, 0);
  ctx.doc.text(normalizePdfText(practicalLabel), ctx.box.innerLeft, y);
  if (subject?.trim()) {
    ctx.doc.text(normalizePdfText(subject.trim()), ctx.box.innerRight, y, { align: "right" });
  }
  y += 18;

  const problemStatement = normalizeProblemStatement(result.problemStatement ?? "");
  const aimText = (result.aim ?? "").trim();
  const heading = `${practicalNumber}. ${practicalDisplayTitle(result.title, aimText)}`;
  y = drawWrappedSerif(ctx, heading, ctx.box.innerLeft, y, ctx.box.innerWidth, 13, 15, "bold");
  y += 10;

  if (problemStatement && normalizePdfText(problemStatement).toLowerCase() !== normalizePdfText(aimText).toLowerCase()) {
    y = drawSectionLabel(ctx, "Problem Statement", y);
    y = drawWrappedSerif(ctx, problemStatement, ctx.box.innerLeft, y, ctx.box.innerWidth, 11, 14);
    y += 10;
  }

  if (aimText && normalizePdfText(aimText).toLowerCase() !== normalizePdfText(problemStatement || practicalDisplayTitle(result.title, aimText)).toLowerCase()) {
    y = drawSectionLabel(ctx, "Aim", y);
    y = drawWrappedSerif(ctx, aimText, ctx.box.innerLeft, y, ctx.box.innerWidth, 11, 14, "normal");
    y += 10;
  }
  y = drawFiguresForSection(ctx, result.figures, "aim", practicalNumber, screenshots, y);

  if (result.theory?.trim()) {
    y = drawSectionLabel(ctx, "Theory", y);
    y = drawWrappedSerif(ctx, result.theory.trim(), ctx.box.innerLeft, y, ctx.box.innerWidth, 11, 14, "normal");
    y += 10;
    y = drawFiguresForSection(ctx, result.figures, "theory", practicalNumber, screenshots, y);
  }

  if (result.algorithm?.trim()) {
    // Keep the heading with its steps: a fresh page is used up front if the
    // whole section fits on one, instead of starting the heading here and
    // immediately overflowing into a stranded one-line orphan.
    y = ensureSectionFits(ctx, y, measureAlgorithmHeight(ctx.doc, result.algorithm, ctx.box.innerWidth));
    y = drawSectionLabel(ctx, "Algorithm", y);
    const algoLines = normalizeAlgorithmLines(result.algorithm);
    for (const line of algoLines) {
      y = drawWrappedSerif(ctx, line, ctx.box.innerLeft, y, ctx.box.innerWidth, 11, 14, "normal");
    }
    y += 8;
    y = drawFiguresForSection(ctx, result.figures, "algorithm", practicalNumber, screenshots, y);
  }

  if (result.assumptions?.length) {
    y = drawSectionLabel(ctx, "Assumptions", y);
    result.assumptions.forEach((assumption) => {
      y = drawWrappedSerif(ctx, `- ${assumption}`, ctx.box.innerLeft, y, ctx.box.innerWidth, 11, 14);
    });
    y += 8;
  }

  if (result.complexityAnalysis?.length) {
    y = ensureSectionFits(ctx, y, 100);
    y = drawSectionLabel(ctx, "Complexity Analysis", y);
    y = drawDataTable(
      ctx,
      ["Algorithm", "Time", "Auxiliary space", "Stored output"],
      result.complexityAnalysis.map((row) => [row.algorithm, row.time, row.auxiliarySpace, row.outputSpace]),
      [0.22, 0.24, 0.26, 0.28],
      y + 5
    );
  }

  if (result.testCases?.length) {
    y = ensureSectionFits(ctx, y, 100);
    y = drawSectionLabel(ctx, "Test Cases (expected results)", y);
    y = drawDataTable(
      ctx,
      ["Scenario", "Input", "Expected result", "Count"],
      result.testCases.map((testCase) => [testCase.scenario, testCase.input, testCase.expected, testCase.count ?? "-"]),
      [0.22, 0.2, 0.44, 0.14],
      y + 5
    );
  }

  // A multi-technology practical prints one labelled Code block per
  // technology; a single-language one prints the flat `code` string exactly as
  // it always has.
  if (result.codeBlocks?.length) {
    for (const block of result.codeBlocks) {
      if (!block.code.trim()) continue;
      const heading = block.label
        ? `Code — ${block.technology} (${block.label})`
        : `Code — ${block.technology}`;
      y = ensureSectionFits(ctx, y, measureCodeBlockHeight(ctx.doc, block.code, ctx.box.innerWidth));
      y = drawSectionLabel(ctx, heading, y);
      y = drawCodeBlock(ctx, block.code, y);
    }
    y = drawFiguresForSection(ctx, result.figures, "code", practicalNumber, screenshots, y);
  } else if (result.code?.trim()) {
    y = ensureSectionFits(ctx, y, measureCodeBlockHeight(ctx.doc, result.code, ctx.box.innerWidth));
    y = drawSectionLabel(ctx, "Code", y);
    y = drawCodeBlock(ctx, result.code, y);
    y = drawFiguresForSection(ctx, result.figures, "code", practicalNumber, screenshots, y);
  }

  if (result.steps && result.steps.length > 0) {
    // Terminal-environment practicals render as a run->observe step
    // sequence instead of one flat Output blob — see drawStepsBlock above.
    const execPath = executionPath?.trim();
    y = ensureSectionFits(
      ctx,
      y,
      measureTerminalBlockHeight(
        ctx.doc,
        buildStepSessionText(
          result.steps[0],
          environment === "ide" ? "terminal" : environment,
          execPath,
          terminalOs
        ),
        ctx.box.innerWidth
      )
    );
    y = drawSectionLabel(ctx, outputSectionLabel(false), y);
    if (result.outputVerification?.note) {
      y = drawWrappedSerif(
        ctx,
        result.outputVerification.note,
        ctx.box.innerLeft,
        y,
        ctx.box.innerWidth,
        10,
        13
      ) + 4;
    }
    y = drawStepsBlock(
      ctx,
      result.steps,
      environment === "ide" ? "terminal" : environment,
      screenshots,
      practicalNumber,
      y,
      execPath,
      terminalOs
    );
    y = drawFiguresForSection(ctx, result.figures, "output", practicalNumber, screenshots, y);
  } else if (result.expectedOutput !== undefined) {
    // The custom path lands inside the PS prompt (buildTerminalSession), so
    // the heading and the terminal block are the only things to keep together.
    const terminalText = buildTerminalSession(
      practicalNumber,
      language,
      result.expectedOutput,
      result,
      environment,
      terminalOs,
      executionPath?.trim()
    );
    const outputAndConclusionHeight =
      measureTerminalBlockHeight(ctx.doc, terminalText, ctx.box.innerWidth) +
      (result.outputVerification?.note
        ? measureSerifSectionHeight(ctx.doc, result.outputVerification.note, ctx.box.innerWidth)
        : 0) +
      (result.conclusion?.trim()
        ? measureSerifSectionHeight(ctx.doc, result.conclusion.trim(), ctx.box.innerWidth)
        : 0);
    y = ensureSectionFits(ctx, y, outputAndConclusionHeight);
    y = drawSectionLabel(ctx, outputSectionLabel(result.outputVerification?.status === "verified"), y);
    if (result.outputVerification?.note) {
      y = drawWrappedSerif(
        ctx,
        result.outputVerification.note,
        ctx.box.innerLeft,
        y,
        ctx.box.innerWidth,
        10,
        13
      ) + 4;
    }
    y = drawTerminalBlock(ctx, terminalText, y, terminalOs, environment);
    y = drawFiguresForSection(ctx, result.figures, "output", practicalNumber, screenshots, y);
  }

  if (result.conclusion?.trim()) {
    y = ensureSectionFits(
      ctx,
      y,
      measureSerifSectionHeight(ctx.doc, result.conclusion.trim(), ctx.box.innerWidth)
    );
    y = drawSectionLabel(ctx, "Conclusion", y);
    y = drawWrappedSerif(
      ctx,
      result.conclusion.trim(),
      ctx.box.innerLeft,
      y,
      ctx.box.innerWidth,
      11,
      14,
      "normal"
    );
    drawFiguresForSection(ctx, result.figures, "conclusion", practicalNumber, screenshots, y);
  }
}

/**
 * Stamps the branding logo on every page. jsPDF pages are independent canvases,
 * so this runs as a post-pass once all pages exist. The `alias` makes jsPDF
 * embed the image data once and reference it from each page.
 */
function drawLogoAllPages(doc: jsPDF, branding?: Branding, skipPage?: number | null) {
  if (!branding?.logoDataUrl || !branding.logoW || !branding.logoH) return;

  const aspect = branding.logoW / branding.logoH;
  let h = LOGO_MAX_H;
  let w = h * aspect;
  if (w > LOGO_MAX_W) {
    w = LOGO_MAX_W;
    h = w / aspect;
  }

  const pageW = doc.internal.pageSize.getWidth();
  const x = pageW - OUTER - w;
  const y = Math.max(4, (OUTER - h) / 2);

  const n = doc.getNumberOfPages();
  for (let p = 1; p <= n; p++) {
    if (p === skipPage) continue; // certificate page has its own centred logo
    doc.setPage(p);
    try {
      doc.addImage(branding.logoDataUrl, branding.logoFormat, x, y, w, h, "ld-logo", "FAST");
    } catch {
      // A corrupt/unsupported image shouldn't sink the whole export.
      return;
    }
  }
}

/** Footer on every page: page number centred, roll no. bottom-left (if set). */
const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"
];

/** "Made on: 17 July 2026, 12:45 PM" — the user's local date/time, formatted
 *  at the moment the PDF is actually built (this whole pipeline runs
 *  client-side, so `new Date()` here is already local, no timezone handling
 *  needed). Injectable `date` only so tests can assert an exact string. */
export function formatMadeOnTimestamp(date: Date = new Date()): string {
  const day = date.getDate();
  const month = MONTH_NAMES[date.getMonth()];
  const year = date.getFullYear();
  const minutes = String(date.getMinutes()).padStart(2, "0");
  const ampm = date.getHours() >= 12 ? "PM" : "AM";
  const hour12 = date.getHours() % 12 || 12;
  return `Made on: ${day} ${month} ${year}, ${hour12}:${minutes} ${ampm}`;
}

/** `madeOn`, when given, is drawn once — bottom-right of the LAST page only.
 *  Deliberately not repeated on every page: unlike the page number and roll
 *  no. (which are meaningfully per-page), a build timestamp is one fact
 *  about the whole document, and printing it on every page of a 20-practical
 *  manual would be exactly the kind of clutter "subtle... does not distract"
 *  is asking to avoid. */
function drawFooterAllPages(doc: jsPDF, branding?: Branding, madeOn?: string) {
  const n = doc.getNumberOfPages();
  const w = doc.internal.pageSize.getWidth();
  const h = doc.internal.pageSize.getHeight();
  const rollNo = normalizePdfText(branding?.rollNo.trim() ?? "");

  for (let p = 1; p <= n; p++) {
    doc.setPage(p);
    doc.setFont(FONT_SERIF, "normal");
    doc.setTextColor(0, 0, 0);

    doc.setFontSize(10);
    doc.text(String(p), w / 2, h - 14, { align: "center" });

    if (rollNo) {
      doc.setFontSize(9);
      doc.text(`Roll/Enrollment no. - ${rollNo}`, OUTER, h - 14);
    }

    if (madeOn && p === n) {
      doc.setFontSize(8);
      doc.setTextColor(140, 140, 145); // muted grey — reads as metadata, not content
      doc.text(madeOn, w - OUTER, h - 14, { align: "right" });
      doc.setTextColor(0, 0, 0);
    }
  }
}

export function startPage(doc: jsPDF, pageW: number, pageH: number): LayoutCtx {
  const box = getContentBox(pageW, pageH);
  drawPageBorder(doc, box);
  return { doc, box, pageW, pageH };
}

/** Cover page: title, subject, language, count. TOC entries are filled in later
 *  (after body layout) via drawTableOfContents, since page numbers aren't known yet. */
/** Shared cover page for both combined-manual PDF builders — `metaLine`
 *  differs per caller (Language + count for Programming, Subject category +
 *  count for General); everything else is identical. */
function drawCoverPage(
  ctx: LayoutCtx,
  subject: string,
  metaLine: string,
  count: number
): number {
  const centerX = ctx.pageW / 2;
  let y = ctx.box.innerTop + 90;

  ctx.doc.setFont(FONT_SERIF, "bold");
  ctx.doc.setFontSize(30);
  ctx.doc.setTextColor(0, 0, 0);
  ctx.doc.text("LAB MANUAL", centerX, y, { align: "center" });
  y += 44;

  ctx.doc.setFontSize(18);
  const subjectLines = ctx.doc.splitTextToSize(
    normalizePdfText(subject.trim() || "-"),
    ctx.box.innerWidth - 40
  ) as string[];
  for (const line of subjectLines) {
    ctx.doc.text(line, centerX, y, { align: "center" });
    y += 24;
  }
  y += 6;

  ctx.doc.setFont(FONT_SERIF, "normal");
  ctx.doc.setFontSize(12);
  ctx.doc.text(normalizePdfText(`${metaLine} - ${count} Practical${count !== 1 ? "s" : ""}`), centerX, y, {
    align: "center"
  });
  y += 18;

  ctx.doc.setDrawColor(0, 0, 0);
  ctx.doc.setLineWidth(0.75);
  ctx.doc.line(ctx.box.innerLeft + 60, y, ctx.box.innerRight - 60, y);
  y += 30;

  return y; // where the TOC may start
}

function drawTableOfContents(
  ctx: LayoutCtx,
  startY: number,
  entries: { practicalNumber: number; aim: string; page: number }[]
): void {
  let y = startY;
  ctx.doc.setFont(FONT_SERIF, "bold");
  ctx.doc.setFontSize(13);
  ctx.doc.setTextColor(0, 0, 0);
  ctx.doc.text("Index", ctx.box.innerLeft, y);
  y += 20;

  ctx.doc.setFont(FONT_SERIF, "normal");
  ctx.doc.setFontSize(10.5);
  const pageColX = ctx.box.innerRight;
  const aimMaxW = ctx.box.innerWidth - 70;

  for (const entry of entries) {
    if (y + 16 > ctx.box.innerBottom) break; // >20 entries won't happen (bulk cap), but be safe
    const aimOneLine = normalizePdfText(entry.aim).replace(/\s+/g, " ").trim();
    let label = `${entry.practicalNumber}. ${aimOneLine}`;
    const lines = ctx.doc.splitTextToSize(label, aimMaxW) as string[];
    if (lines.length > 1) label = lines[0].replace(/\s+\S*$/, "") + "...";
    ctx.doc.text(label, ctx.box.innerLeft, y);
    ctx.doc.text(String(entry.page), pageColX, y, { align: "right" });
    y += 16;
  }
}

/** Centred fill-in line: draws a rule and returns its baseline y. */
function drawBlankLine(ctx: LayoutCtx, centerX: number, y: number, halfWidth: number) {
  ctx.doc.setDrawColor(0, 0, 0);
  ctx.doc.setLineWidth(0.75);
  ctx.doc.line(centerX - halfWidth, y, centerX + halfWidth, y);
}

/**
 * Certificate front-matter page (drawn on the current page, which must already
 * have its border): institution + logo header, CERTIFICATE title, statement
 * block with fill-in blanks, and signature lines along the bottom.
 */
function drawCertificatePage(ctx: LayoutCtx, branding: Branding | undefined, subject: string): void {
  const centerX = ctx.pageW / 2;
  let y = ctx.box.innerTop + 42;

  // Prominent centred logo (the per-page top-right stamp skips this page).
  if (branding?.logoDataUrl && branding.logoW && branding.logoH) {
    const aspect = branding.logoW / branding.logoH;
    let h = 64;
    let w = h * aspect;
    if (w > 220) {
      w = 220;
      h = w / aspect;
    }
    try {
      ctx.doc.addImage(branding.logoDataUrl, branding.logoFormat, centerX - w / 2, y, w, h, "ld-logo", "FAST");
      y += h + 30;
    } catch {
      // A corrupt image shouldn't sink the export — continue without it.
      y += 10;
    }
  }

  ctx.doc.setTextColor(0, 0, 0);
  const institution = normalizePdfText(branding?.institution.trim() ?? "");
  if (institution) {
    ctx.doc.setFont(FONT_SERIF, "bold");
    ctx.doc.setFontSize(20);
    const lines = ctx.doc.splitTextToSize(institution, ctx.box.innerWidth - 60) as string[];
    for (const line of lines) {
      ctx.doc.text(line, centerX, y, { align: "center" });
      y += 26;
    }
  } else {
    drawBlankLine(ctx, centerX, y, 150);
    y += 26;
  }

  y += 26;
  ctx.doc.setFont(FONT_SERIF, "bold");
  ctx.doc.setFontSize(26);
  ctx.doc.text("CERTIFICATE", centerX, y, { align: "center" });
  y += 12;
  ctx.doc.setDrawColor(ACCENT[0], ACCENT[1], ACCENT[2]);
  ctx.doc.setLineWidth(1.4);
  ctx.doc.line(centerX - 78, y, centerX + 78, y);
  y += 46;

  const rollNo = normalizePdfText(branding?.rollNo.trim() ?? "");
  const studentName = normalizePdfText(branding?.studentName?.trim() ?? "") || "______________________________________";
  const department = normalizePdfText(branding?.department?.trim() ?? "") || "________________________";
  const academicYear = normalizePdfText(branding?.academicYear?.trim() ?? "") || "20____ - 20____";
  const statement =
    `This is to certify that ${studentName} ` +
    `Enrollment No. ${rollNo || "____________________"} of ${department} Department ` +
    `has satisfactorily completed the practical work in ` +
    `${normalizePdfText(subject.trim()) || "________________________________"} as prescribed by the institution ` +
    `during the academic year ${academicYear}.`;
  ctx.doc.setFont(FONT_SERIF, "normal");
  ctx.doc.setFontSize(12);
  const stLines = ctx.doc.splitTextToSize(statement, ctx.box.innerWidth - 30) as string[];
  for (const line of stLines) {
    ctx.doc.text(line, ctx.box.innerLeft + 15, y);
    y += 26;
  }

  // Signature lines pinned near the bottom of the border box.
  const signY = ctx.box.innerBottom - 64;
  const labels = ["Date of Submission", "Staff In Charge", "Head of Department"];
  ctx.doc.setFont(FONT_SERIF, "normal");
  ctx.doc.setFontSize(10);
  labels.forEach((label, i) => {
    const cx = ctx.box.innerLeft + (ctx.box.innerWidth * (2 * i + 1)) / 6;
    if (i === 0 && branding?.submissionDate?.trim()) {
      ctx.doc.text(normalizePdfText(branding.submissionDate.trim()), cx, signY - 3, { align: "center" });
    } else {
      drawBlankLine(ctx, cx, signY, 62);
    }
    ctx.doc.text(label, cx, signY + 16, { align: "center" });
  });
}

type IndexEntry = { practicalNumber: number; aim: string; page: number };

function splitIndexEntries(ctx: LayoutCtx, entries: IndexEntry[]): IndexEntry[][] {
  const titleW = ctx.box.innerWidth * INDEX_COL_FRACTIONS.title;
  const availableHeight = ctx.box.innerBottom - (ctx.box.innerTop + 26 + 10 + 24 + 26);
  ctx.doc.setFont(FONT_SERIF, "normal");
  ctx.doc.setFontSize(9.5);
  const pages: IndexEntry[][] = [[]];
  let usedHeight = 0;
  for (const entry of entries) {
    const title = normalizePdfText(entry.aim).replace(/\s+/g, " ").trim() || "-";
    const lines = ctx.doc.splitTextToSize(title, titleW - 20) as string[];
    const rowHeight = 10 + lines.length * 12;
    if (usedHeight + rowHeight > availableHeight && pages[pages.length - 1].length > 0) {
      pages.push([]);
      usedHeight = 0;
    }
    pages[pages.length - 1].push(entry);
    usedHeight += rowHeight;
  }
  return pages;
}

/** Column widths as fractions of the table width. Date and Remarks/Marks are
 *  left blank for handwritten fill-in — no data is ever drawn into them. */
const INDEX_COL_FRACTIONS = {
  sr: 0.08,
  title: 0.4,
  page: 0.1,
  date: 0.18,
  remarks: 0.24
} as const;

/**
 * Dedicated index page (drawn onto an already-reserved bordered page):
 * Sr. No. / Practical Title / Page No. / Date / Remarks / Marks, with a
 * white header row (coral text + underline) and zebra body rows.
 */
function drawIndexPage(ctx: LayoutCtx, entries: IndexEntry[]): void {
  const centerX = ctx.pageW / 2;
  let y = ctx.box.innerTop + 26;

  ctx.doc.setTextColor(0, 0, 0);
  ctx.doc.setFont(FONT_SERIF, "bold");
  ctx.doc.setFontSize(18);
  ctx.doc.text("INDEX", centerX, y, { align: "center" });
  y += 10;
  ctx.doc.setDrawColor(ACCENT[0], ACCENT[1], ACCENT[2]);
  ctx.doc.setLineWidth(1.4);
  ctx.doc.line(centerX - 40, y, centerX + 40, y);
  y += 24;

  const srW = ctx.box.innerWidth * INDEX_COL_FRACTIONS.sr;
  const titleW = ctx.box.innerWidth * INDEX_COL_FRACTIONS.title;
  const pageColW = ctx.box.innerWidth * INDEX_COL_FRACTIONS.page;
  const dateW = ctx.box.innerWidth * INDEX_COL_FRACTIONS.date;
  const remarksW = ctx.box.innerWidth * INDEX_COL_FRACTIONS.remarks;
  const srX = ctx.box.innerLeft;
  const titleX = srX + srW;
  const pageX = titleX + titleW;
  const dateX = pageX + pageColW;
  const remarksX = dateX + dateW;
  const tableX = srX;
  const tableTop = y;

  // Header row: white fill (was solid coral) with a thin coral underline so
  // the header keeps visual weight without the fill carrying it.
  const headH = 26;
  ctx.doc.setFillColor(255, 255, 255);
  ctx.doc.rect(tableX, y, ctx.box.innerWidth, headH, "F");
  ctx.doc.setFont(FONT_SERIF, "bold");
  ctx.doc.setFontSize(10);
  ctx.doc.setTextColor(ACCENT[0], ACCENT[1], ACCENT[2]);
  const headBase = y + headH / 2 + 3.5;
  ctx.doc.text("Sr. No.", srX + srW / 2, headBase, { align: "center" });
  ctx.doc.text("Practical Title / Aim", titleX + 10, headBase);
  ctx.doc.text("Page No.", pageX + pageColW / 2, headBase, { align: "center" });
  ctx.doc.text("Date", dateX + dateW / 2, headBase, { align: "center" });
  ctx.doc.text("Remarks / Marks", remarksX + remarksW / 2, headBase, { align: "center" });
  y += headH;
  const headerBottomY = y;

  const bodyFontSize = 9.5;
  const lineH = 12;
  const rowBounds: number[] = [y];

  ctx.doc.setFont(FONT_SERIF, "normal");
  ctx.doc.setFontSize(bodyFontSize);
  entries.forEach((entry, i) => {
    const title = normalizePdfText(entry.aim).replace(/\s+/g, " ").trim() || "-";
    const lines = ctx.doc.splitTextToSize(title, titleW - 20) as string[];
    const rowH = 10 + lines.length * lineH;
    if (y + rowH > ctx.box.innerBottom) throw new Error("Index page overflow; reserve another index page.");

    if (i % 2 === 1) {
      ctx.doc.setFillColor(TABLE_ZEBRA[0], TABLE_ZEBRA[1], TABLE_ZEBRA[2]);
      ctx.doc.rect(tableX, y, ctx.box.innerWidth, rowH, "F");
    }
    ctx.doc.setTextColor(0, 0, 0);
    ctx.doc.setFontSize(bodyFontSize);
    const firstBase = y + 15;
    ctx.doc.text(String(entry.practicalNumber), srX + srW / 2, firstBase, { align: "center" });
    lines.forEach((line, li) => {
      ctx.doc.text(line, titleX + 10, firstBase + li * lineH);
    });
    ctx.doc.text(String(entry.page), pageX + pageColW / 2, firstBase, { align: "center" });
    // Date and Remarks / Marks are intentionally left blank for handwriting.
    y += rowH;
    rowBounds.push(y);
  });

  // Grid: row separators, column separators, outer frame.
  ctx.doc.setDrawColor(TABLE_BORDER[0], TABLE_BORDER[1], TABLE_BORDER[2]);
  ctx.doc.setLineWidth(0.5);
  for (const rowY of rowBounds) {
    ctx.doc.line(tableX, rowY, tableX + ctx.box.innerWidth, rowY);
  }
  for (const colX of [titleX, pageX, dateX, remarksX]) {
    ctx.doc.line(colX, tableTop + headH, colX, y);
  }

  // Painted after the grey grid so it wins at the header/body boundary,
  // which sits at the same y as the grey row separator drawn above.
  ctx.doc.setDrawColor(ACCENT[0], ACCENT[1], ACCENT[2]);
  ctx.doc.setLineWidth(1);
  ctx.doc.line(tableX, headerBottomY, tableX + ctx.box.innerWidth, headerBottomY);

  drawDoubleBorder(ctx.doc, tableX, tableTop, ctx.box.innerWidth, y - tableTop);
}

export function buildSinglePracticalPdf(
  subject: string,
  practicalNumber: number,
  result: PracticalResult,
  language: string = "Python",
  branding?: Branding,
  executionPath?: string,
  environment: PdfEnvironment = "ide",
  screenshots?: ScreenshotMap,
  terminalOs: TerminalOs = "mac"
): jsPDF {
  const doc = new jsPDF({ orientation: "p", unit: "pt", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();

  let certPage: number | null = null;
  let indexPage: number | null = null;

  if (branding?.includeCertificate) {
    const certCtx = startPage(doc, pageW, pageH);
    drawCertificatePage(certCtx, branding, subject);
    certPage = doc.getNumberOfPages();
    doc.addPage();
  }
  if (branding?.includeIndex) {
    startPage(doc, pageW, pageH); // border only; table back-filled after layout
    indexPage = doc.getNumberOfPages();
    doc.addPage();
  }

  const ctx = startPage(doc, pageW, pageH);
  const bodyStartPage = doc.getNumberOfPages();
  drawPracticalBody(
    ctx,
    practicalNumber,
    `Practical - ${practicalNumber}`,
    language,
    result,
    subject,
    executionPath,
    environment,
    screenshots,
    terminalOs
  );

  if (indexPage !== null) {
    doc.setPage(indexPage);
    drawIndexPage(ctx, [{ practicalNumber, aim: practicalDisplayTitle(result.title, result.aim), page: bodyStartPage }]);
  }

  drawLogoAllPages(doc, branding, certPage);
  drawFooterAllPages(doc, branding, formatMadeOnTimestamp());
  return doc;
}

/** Pure measurement mirror of a generic serif section (drawSectionLabel +
 *  one drawWrappedSerif call at body size 11 / line height 14 + trailing
 *  spacer) — the general-practical analogue of measureAlgorithmHeight. */
export function measureSerifSectionHeight(doc: jsPDF, text: string, maxW: number): number {
  doc.setFont(FONT_SERIF, "normal");
  doc.setFontSize(11);
  const lines = (doc.splitTextToSize(normalizePdfText(text), maxW) as string[]).length;
  return SECTION_HEADING_H + lines * 14 + 10;
}

/**
 * Body of a General Practical: the same page chrome and typography as the
 * programming body, but sections come from the AI-chosen ordered list rather
 * than fixed fields — only sections that exist are drawn, in order.
 */
function drawGeneralPracticalBody(
  ctx: LayoutCtx,
  practicalNumber: number,
  title: string,
  result: GeneralPracticalResult,
  subject?: string,
  screenshots?: ScreenshotMap
): void {
  let y = ctx.box.innerTop + 8;

  ctx.doc.setFont(FONT_SERIF, "bold");
  ctx.doc.setFontSize(11);
  ctx.doc.setTextColor(0, 0, 0);
  ctx.doc.text(normalizePdfText(`Practical - ${practicalNumber}`), ctx.box.innerLeft, y);
  if (subject?.trim()) {
    ctx.doc.text(normalizePdfText(subject.trim()), ctx.box.innerRight, y, { align: "right" });
  }
  y += 18;

  const headingText = title.trim();
  const heading = headingText ? `${practicalNumber}. ${headingText}` : `${practicalNumber}.`;
  y = drawWrappedSerif(ctx, heading, ctx.box.innerLeft, y, ctx.box.innerWidth, 13, 15, "bold");
  y += 10;

  result.sections.forEach((section, index) => {
    const text = section.content.trim();
    if (!text) return;
    // Same keep-together rule as the programming sections: break early when
    // the whole section fits on a fresh page, never strand a lone heading.
    y = ensureSectionFits(ctx, y, measureSerifSectionHeight(ctx.doc, text, ctx.box.innerWidth));
    y = drawSectionLabel(ctx, section.title, y);
    y = drawWrappedSerif(ctx, text, ctx.box.innerLeft, y, ctx.box.innerWidth, 11, 14, "normal");
    y += 10;
    // A general practical's figure travels with its section, so the slot key
    // is the section index (see GeneralPracticalSection.figure).
    if (section.figure) {
      const asset = screenshots?.[`${practicalNumber}:f${index}`];
      if (!asset) return;
      y = ensureSectionFits(ctx, y, measureScreenshotSlotHeight(asset, ctx.box.innerWidth));
      y = drawScreenshotSlot(ctx, section.figure.caption, asset, y);
    }
  });
}

export function buildGeneralPracticalPdf(
  subject: string,
  practicalNumber: number,
  title: string,
  result: GeneralPracticalResult,
  branding?: Branding,
  screenshots?: ScreenshotMap,
  referenceInstitution?: string
): jsPDF {
  const doc = new jsPDF({ orientation: "p", unit: "pt", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();

  let certPage: number | null = null;
  let indexPage: number | null = null;

  if (branding?.includeCertificate) {
    const certCtx = startPage(doc, pageW, pageH);
    drawCertificatePage(certCtx, branding, subject);
    certPage = doc.getNumberOfPages();
    doc.addPage();
  }
  if (branding?.includeIndex) {
    startPage(doc, pageW, pageH); // border only; table back-filled after layout
    indexPage = doc.getNumberOfPages();
    doc.addPage();
  }

  const ctx = startPage(doc, pageW, pageH);
  const bodyStartPage = doc.getNumberOfPages();
  drawGeneralPracticalBody(ctx, practicalNumber, title, result, referenceInstitution ?? subject, screenshots);

  if (indexPage !== null) {
    doc.setPage(indexPage);
    drawIndexPage(ctx, [{ practicalNumber, aim: title, page: bodyStartPage }]);
  }

  drawLogoAllPages(doc, branding, certPage);
  drawFooterAllPages(doc, branding, formatMadeOnTimestamp());
  return doc;
}

function isBulkManifestItem<TResult>(
  item: { practicalNumber: number } | BulkManifestItem<TResult>
): item is BulkManifestItem<TResult> {
  return "status" in item && "originalTitleOrAim" in item;
}

function normalizeProgrammingManifest(
  items: readonly ProgrammingCombinedItem[],
  environment: PdfEnvironment
): BulkManifestItem<PracticalResult>[] {
  return items.map((item) => {
    if (isBulkManifestItem(item)) return item;
    return {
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
    };
  });
}

function normalizeGeneralManifest(
  items: readonly GeneralCombinedItem[]
): BulkManifestItem<GeneralPracticalResult>[] {
  return items.map((item) => {
    if (isBulkManifestItem(item)) return item;
    return {
      practicalNumber: item.practicalNumber,
      originalTitleOrAim: item.title,
      status: "generated",
      result: item.result,
      reservedPageCount: 0,
      reservation: {
        sections: item.result.sections.map((section) => section.title),
        hasFigures: item.result.sections.some((section) => Boolean(section.figure))
      }
    };
  });
}

function measureProgrammingPageCount(
  subject: string,
  language: string,
  item: BulkManifestItem<PracticalResult>,
  executionPath: string | undefined,
  environment: PdfEnvironment,
  screenshots: ScreenshotMap | undefined,
  terminalOs: TerminalOs
): number | null {
  if (!item.result || (item.status !== "generated" && item.status !== "manual")) return null;
  const result = { ...item.result, title: item.originalTitleOrAim };
  const doc = new jsPDF({ orientation: "p", unit: "pt", format: "a4" });
  const ctx = startPage(doc, doc.internal.pageSize.getWidth(), doc.internal.pageSize.getHeight());
  drawPracticalBody(
    ctx,
    item.practicalNumber,
    `Practical - ${item.practicalNumber}`,
    language,
    result,
    subject,
    executionPath,
    environment,
    screenshots,
    terminalOs
  );
  return doc.getNumberOfPages();
}

function measureGeneralPageCounts(
  subject: string,
  manifest: readonly BulkManifestItem<GeneralPracticalResult>[],
  screenshots?: ScreenshotMap
): Map<number, number> {
  const counts = new Map<number, number>();
  manifest.forEach((item) => {
    if (!item.result || (item.status !== "generated" && item.status !== "manual")) return;
    const doc = new jsPDF({ orientation: "p", unit: "pt", format: "a4" });
    const ctx = startPage(doc, doc.internal.pageSize.getWidth(), doc.internal.pageSize.getHeight());
    drawGeneralPracticalBody(
      ctx,
      item.practicalNumber,
      item.originalTitleOrAim,
      item.result,
      subject,
      screenshots
    );
    counts.set(item.practicalNumber, doc.getNumberOfPages());
  });
  return counts;
}

function drawReservedPracticalPage(
  ctx: LayoutCtx,
  practicalNumber: number,
  originalTitleOrAim: string,
  subject: string,
  continuation: boolean
) {
  const { doc, box } = ctx;
  if (continuation) {
    doc.setFont(FONT_SERIF, "bold");
    doc.setFontSize(12);
    doc.text(`Practical ${practicalNumber} - continued`, box.innerLeft, box.innerTop);
    doc.setFont(FONT_SERIF, "italic");
    doc.setFontSize(10.5);
    doc.text("Reserved for manual completion", box.innerLeft, box.innerTop + 24);
    return;
  }

  doc.setFont(FONT_SERIF, "bold");
  doc.setFontSize(11);
  doc.text(`Practical - ${practicalNumber}`, box.innerLeft, box.innerTop);
  doc.setFont(FONT_SERIF, "normal");
  doc.text(normalizePdfText(subject), box.innerRight, box.innerTop, { align: "right" });
  let y = box.innerTop + 32;
  doc.setFont(FONT_SERIF, "bold");
  doc.setFontSize(15);
  y = drawWrappedSerif(
    ctx,
    `${practicalNumber}. ${normalizePdfText(originalTitleOrAim)}`,
    box.innerLeft,
    y,
    box.innerWidth,
    15,
    18,
    "bold"
  ) + 14;
  y = drawSectionLabel(ctx, "Aim", y);
  y = drawWrappedSerif(
    ctx,
    normalizePdfText(originalTitleOrAim),
    box.innerLeft,
    y,
    box.innerWidth,
    11,
    15
  ) + 16;
  y = drawSectionLabel(ctx, "Generation Status", y);
  y = drawWrappedSerif(
    ctx,
    "This practical could not be generated automatically.",
    box.innerLeft,
    y,
    box.innerWidth,
    11,
    15
  ) + 12;
  doc.setFont(FONT_SERIF, "italic");
  doc.setFontSize(11);
  doc.text("Reserved for manual completion", box.innerLeft, y);
}

function addReservedPracticalPages(
  doc: jsPDF,
  pageW: number,
  pageH: number,
  practicalNumber: number,
  originalTitleOrAim: string,
  subject: string,
  pageCount: number
) {
  for (let pageIndex = 0; pageIndex < pageCount; pageIndex++) {
    doc.addPage();
    const ctx = startPage(doc, pageW, pageH);
    drawReservedPracticalPage(
      ctx,
      practicalNumber,
      originalTitleOrAim,
      subject,
      pageIndex > 0
    );
  }
}

function* buildCombinedLabManualPdfSteps(
  subject: string,
  language: string,
  items: readonly ProgrammingCombinedItem[],
  branding?: Branding,
  executionPath?: string,
  environment: PdfEnvironment = "ide",
  screenshots?: ScreenshotMap,
  terminalOs: TerminalOs = "mac"
): Generator<void, jsPDF, void> {
  const manifest = normalizeProgrammingManifest(items, environment);
  const doc = new jsPDF({ orientation: "p", unit: "pt", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();

  // Page 1: cover. Bodies are rendered first so the TOC/index can reference
  // real page numbers; reserved front-matter pages are back-filled afterwards.
  const coverCtx = startPage(doc, pageW, pageH);
  const tocStartY = drawCoverPage(coverCtx, subject, `Language: ${language}`, manifest.length);

  let certPage: number | null = null;
  const indexPages: number[] = [];
  const plannedIndexSlices = splitIndexEntries(
    coverCtx,
    manifest.map((item) => ({
      practicalNumber: item.practicalNumber,
      aim: item.originalTitleOrAim,
      page: 0
    }))
  );

  if (branding?.includeCertificate) {
    doc.addPage();
    const certCtx = startPage(doc, pageW, pageH);
    drawCertificatePage(certCtx, branding, subject);
    certPage = doc.getNumberOfPages();
  }
  if (branding?.includeIndex) {
    plannedIndexSlices.forEach(() => {
      doc.addPage();
      startPage(doc, pageW, pageH);
      indexPages.push(doc.getNumberOfPages());
    });
  }

  const measuredPageCounts = new Map<number, number>();
  for (const item of manifest) {
    const pageCount = measureProgrammingPageCount(
      subject,
      language,
      item,
      executionPath,
      environment,
      screenshots,
      terminalOs
    );
    if (pageCount !== null) measuredPageCounts.set(item.practicalNumber, pageCount);
    // Measuring is the first pass of canonical pagination. Yield here as well
    // as after rendering so the responsive builder never measures a full
    // large manual in one uninterrupted browser task.
    yield;
  }
  const firstBodyPage = 2 + (branding?.includeCertificate ? 1 : 0) + indexPages.length;
  const pagePlan = planBulkPages({ manifest, firstBodyPage, measuredPageCounts });
  const tocEntries: IndexEntry[] = pagePlan.map((item) => ({
    practicalNumber: item.practicalNumber,
    aim: item.originalTitleOrAim,
    page: item.startPage
  }));

  for (const item of pagePlan) {
    if (item.result && (item.status === "generated" || item.status === "manual")) {
      const result = { ...item.result, title: item.originalTitleOrAim };
      doc.addPage();
      const before = doc.getNumberOfPages();
      const ctx = startPage(doc, pageW, pageH);
      drawPracticalBody(
        ctx,
        item.practicalNumber,
        `Practical - ${item.practicalNumber}`,
        language,
        result,
        subject,
        executionPath,
        environment,
        screenshots,
        terminalOs
      );
      const rendered = doc.getNumberOfPages() - before + 1;
      if (rendered !== item.pageCount) {
        throw new Error(`Pagination changed while rendering practical ${item.practicalNumber}.`);
      }
    } else {
      addReservedPracticalPages(
        doc,
        pageW,
        pageH,
        item.practicalNumber,
        item.originalTitleOrAim,
        subject,
        item.pageCount
      );
    }
    // The responsive wrapper yields here. The synchronous builder simply
    // drains the generator, preserving its long-standing API for tests and
    // single-threaded callers.
    yield;
  }

  if (indexPages.length) {
    let offset = 0;
    indexPages.forEach((page, index) => {
      doc.setPage(page);
      const count = plannedIndexSlices[index].length;
      drawIndexPage(coverCtx, tocEntries.slice(offset, offset + count));
      offset += count;
    });
  } else {
    doc.setPage(1);
    drawTableOfContents(coverCtx, tocStartY, tocEntries);
  }

  drawLogoAllPages(doc, branding, certPage);
  drawFooterAllPages(doc, branding, formatMadeOnTimestamp());
  return doc;
}

export function buildCombinedLabManualPdf(
  subject: string,
  language: string,
  items: readonly ProgrammingCombinedItem[],
  branding?: Branding,
  executionPath?: string,
  environment: PdfEnvironment = "ide",
  screenshots?: ScreenshotMap,
  terminalOs: TerminalOs = "mac"
): jsPDF {
  const steps = buildCombinedLabManualPdfSteps(
    subject,
    language,
    items,
    branding,
    executionPath,
    environment,
    screenshots,
    terminalOs
  );
  for (;;) {
    const next = steps.next();
    if (next.done) return next.value;
  }
}

function yieldToBrowser(): Promise<void> {
  if (typeof MessageChannel !== "undefined") {
    return new Promise((resolve) => {
      const channel = new MessageChannel();
      channel.port1.onmessage = () => {
        channel.port1.close();
        channel.port2.close();
        resolve();
      };
      channel.port2.postMessage(undefined);
    });
  }
  return new Promise((resolve) => setTimeout(resolve, 0));
}

/** Builds a combined manual in the browser without monopolising the main
 * thread for the entire batch. One practical is rendered per slice; document
 * bytes and ordering stay identical to the synchronous builder. */
export async function buildCombinedLabManualPdfResponsive(
  subject: string,
  language: string,
  items: readonly ProgrammingCombinedItem[],
  branding?: Branding,
  executionPath?: string,
  environment: PdfEnvironment = "ide",
  screenshots?: ScreenshotMap,
  terminalOs: TerminalOs = "mac",
  yieldControl: () => Promise<void> = yieldToBrowser
): Promise<jsPDF> {
  const steps = buildCombinedLabManualPdfSteps(
    subject,
    language,
    items,
    branding,
    executionPath,
    environment,
    screenshots,
    terminalOs
  );
  for (;;) {
    const next = steps.next();
    if (next.done) return next.value;
    await yieldControl();
  }
}

/** General-lab counterpart of buildCombinedLabManualPdf — identical cover/
 *  cert/index/footer scaffolding, built from drawGeneralPracticalBody instead
 *  of drawPracticalBody. `categoryLabel` fills the cover's meta line in
 *  place of a programming language. */
export function buildCombinedGeneralManualPdf(
  subject: string,
  categoryLabel: string,
  items: readonly GeneralCombinedItem[],
  branding?: Branding,
  screenshots?: ScreenshotMap
): jsPDF {
  const manifest = normalizeGeneralManifest(items);
  const doc = new jsPDF({ orientation: "p", unit: "pt", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();

  const coverCtx = startPage(doc, pageW, pageH);
  const tocStartY = drawCoverPage(coverCtx, subject, `Subject category: ${categoryLabel}`, manifest.length);

  let certPage: number | null = null;
  const indexPages: number[] = [];
  const plannedIndexSlices = splitIndexEntries(
    coverCtx,
    manifest.map((item) => ({
      practicalNumber: item.practicalNumber,
      aim: item.originalTitleOrAim,
      page: 0
    }))
  );

  if (branding?.includeCertificate) {
    doc.addPage();
    const certCtx = startPage(doc, pageW, pageH);
    drawCertificatePage(certCtx, branding, subject);
    certPage = doc.getNumberOfPages();
  }
  if (branding?.includeIndex) {
    plannedIndexSlices.forEach(() => {
      doc.addPage();
      startPage(doc, pageW, pageH);
      indexPages.push(doc.getNumberOfPages());
    });
  }

  const measuredPageCounts = measureGeneralPageCounts(subject, manifest, screenshots);
  const firstBodyPage = 2 + (branding?.includeCertificate ? 1 : 0) + indexPages.length;
  const pagePlan = planBulkPages({ manifest, firstBodyPage, measuredPageCounts });
  const tocEntries: IndexEntry[] = pagePlan.map((item) => ({
    practicalNumber: item.practicalNumber,
    aim: item.originalTitleOrAim,
    page: item.startPage
  }));

  pagePlan.forEach((item) => {
    if (item.result && (item.status === "generated" || item.status === "manual")) {
      doc.addPage();
      const before = doc.getNumberOfPages();
      const ctx = startPage(doc, pageW, pageH);
      drawGeneralPracticalBody(
        ctx,
        item.practicalNumber,
        item.originalTitleOrAim,
        item.result,
        subject,
        screenshots
      );
      const rendered = doc.getNumberOfPages() - before + 1;
      if (rendered !== item.pageCount) {
        throw new Error(`Pagination changed while rendering practical ${item.practicalNumber}.`);
      }
    } else {
      addReservedPracticalPages(
        doc,
        pageW,
        pageH,
        item.practicalNumber,
        item.originalTitleOrAim,
        subject,
        item.pageCount
      );
    }
  });

  if (indexPages.length) {
    let offset = 0;
    indexPages.forEach((page, index) => {
      doc.setPage(page);
      const count = plannedIndexSlices[index].length;
      drawIndexPage(coverCtx, tocEntries.slice(offset, offset + count));
      offset += count;
    });
  } else {
    doc.setPage(1);
    drawTableOfContents(coverCtx, tocStartY, tocEntries);
  }

  drawLogoAllPages(doc, branding, certPage);
  drawFooterAllPages(doc, branding, formatMadeOnTimestamp());
  return doc;
}
