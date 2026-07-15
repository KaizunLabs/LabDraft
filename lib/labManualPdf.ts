import jsPDF from "jspdf";
import type { PracticalLanguage, PracticalResult } from "@/lib/ai-types";
import type { Branding } from "@/lib/branding";

/** A4 pt @ 72 dpi */
const A4_W = 595.28;
const A4_H = 841.89;

/** Space outside the black border for page edge + footer number */
const OUTER = 40;
const FOOTER_H = 32;
const INNER_PAD = 16;

/** Body / headings: Times (closest built-in to Times New Roman / Georgia) */
const FONT_SERIF = "times";
const FONT_MONO = "courier";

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

function drawPageBorder(doc: jsPDF, box: ContentBox) {
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(1);
  doc.rect(box.borderX, box.borderY, box.borderW, box.borderH, "S");
}

function appendNumberedAlgorithmLines(raw: string): string[] {
  const lines = raw
    .trim()
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length === 0) return ["—"];
  const looksNumbered = lines.every((l) => /^\d+[\).\]]\s?/.test(l));
  if (looksNumbered) return lines;
  return lines.map((l, i) => `${i + 1}. ${l}`);
}

function runCommandForPractical(n: number, language: PracticalLanguage): string {
  const base = `practical${n}`;
  switch (language) {
    case "Python":
      return `python ${base}.py`;
    case "C":
      return `gcc ${base}.c -o ${base}.exe; .\\${base}.exe`;
    case "C++":
      return `g++ ${base}.cpp -o ${base}.exe; .\\${base}.exe`;
    case "Java":
      return `javac ${base}.java; java ${base}`;
    case "HTML/CSS":
      return `start ${base}.html`;
    case "SQL":
      return `sqlite3 lab.db < ${base}.sql`;
    default:
      return `python ${base}.py`;
  }
}

function buildTerminalSession(practicalNumber: number, language: PracticalLanguage, output: string): string {
  const cmd = runCommandForPractical(practicalNumber, language);
  const ps = "PS C:\\Users\\Student\\Desktop";
  const body = output.trim() || "(no console output)";
  return `${ps}> ${cmd}\n${body}\n${ps}> █`;
}

type LayoutCtx = {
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
  const lines = ctx.doc.splitTextToSize(text, maxW) as string[];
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

function drawSectionLabel(ctx: LayoutCtx, label: string, y: number): number {
  ctx.doc.setFont(FONT_SERIF, "bold");
  ctx.doc.setFontSize(12);
  ctx.doc.setTextColor(0, 0, 0);
  if (y + 16 > ctx.box.innerBottom) y = addPageWithBorder(ctx);
  ctx.doc.text(label, ctx.box.innerLeft, y);
  return y + 14;
}

function wrapCodeLines(doc: jsPDF, code: string, maxW: number, monoSize: number): string[] {
  doc.setFont(FONT_MONO, "normal");
  doc.setFontSize(monoSize);
  const out: string[] = [];
  const rows = code.split(/\r?\n/);
  for (const row of rows) {
    if (row.trim() === "") {
      out.push("");
    } else {
      const charWidth = doc.getStringUnitWidth("M") * monoSize / 1000 * doc.internal.scaleFactor;
      const maxChars = Math.max(1, Math.floor(maxW / charWidth));
      if (row.length <= maxChars) {
        out.push(row);
      } else {
        for (let i = 0; i < row.length; i += maxChars) {
          out.push(row.slice(i, i + maxChars));
        }
      }
    }
  }
  return out.length > 0 ? out : ["—"];
}

function drawCodeBlock(ctx: LayoutCtx, code: string, y: number): number {
  const pad = 10;
  const monoSize = 9;
  const lineH = 11;
  ctx.doc.setFont(FONT_MONO, "normal");
  ctx.doc.setFontSize(monoSize);
  const maxInner = ctx.box.innerWidth - pad * 2;
  const allLines = wrapCodeLines(ctx.doc, code, maxInner, monoSize);

  let idx = 0;
  while (idx < allLines.length) {
    if (y + pad + lineH > ctx.box.innerBottom) {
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
    ctx.doc.setFont(FONT_MONO, "normal");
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
    }
  }
  return y;
}

function wrapTerminalVisualLines(doc: jsPDF, session: string, maxW: number, monoSize: number): string[] {
  doc.setFont(FONT_MONO, "normal");
  doc.setFontSize(monoSize);
  const out: string[] = [];
  const charWidth = doc.getStringUnitWidth("M") * monoSize / 1000 * doc.internal.scaleFactor;
  const maxChars = Math.max(1, Math.floor(maxW / charWidth));

  for (const row of session.split(/\r?\n/)) {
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

function drawTerminalBlock(ctx: LayoutCtx, session: string, y: number): number {
  const padX = 10;
  const padY = 10;
  const barH = 18;
  const monoSize = 8.5;
  const lineH = 10.5;
  const topBarColor: [number, number, number] = [45, 45, 48];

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
    ctx.doc.setFont(FONT_SERIF, "normal");
    ctx.doc.setFontSize(8);
    ctx.doc.setTextColor(160, 160, 165);
    ctx.doc.text("Terminal", ctx.box.innerLeft + 52, y + barH - 5);

    ctx.doc.setFont(FONT_MONO, "normal");
    ctx.doc.setFontSize(monoSize);
    let ty = y + barH + padY + monoSize * 0.75;
    for (const ln of chunkLines) {
      if (/^\s*PS\s/.test(ln)) ctx.doc.setTextColor(255, 255, 255);
      else ctx.doc.setTextColor(0, 255, 65);
      ctx.doc.text(ln, ctx.box.innerLeft + padX, ty, { maxWidth: maxTextW });
      ty += lineH;
    }

    y += boxH + 12;
    if (lineIdx < lines.length) {
      y = addPageWithBorder(ctx);
    }
  }

  return y;
}

function drawPracticalBody(
  ctx: LayoutCtx,
  practicalNumber: number,
  practicalLabel: string,
  language: PracticalLanguage,
  result: PracticalResult,
  subject?: string
): void {
  let y = ctx.box.innerTop + 8;

  ctx.doc.setFont(FONT_SERIF, "bold");
  ctx.doc.setFontSize(11);
  ctx.doc.setTextColor(0, 0, 0);
  ctx.doc.text(practicalLabel, ctx.box.innerLeft, y);
  if (subject?.trim()) {
    ctx.doc.text(subject.trim(), ctx.box.innerRight, y, { align: "right" });
  }
  y += 18;

  const aimText = (result.aim ?? "").trim();
  const heading = aimText ? `${practicalNumber}. ${aimText}` : `${practicalNumber}.`;
  y = drawWrappedSerif(ctx, heading, ctx.box.innerLeft, y, ctx.box.innerWidth, 13, 15, "bold");
  y += 10;

  if (aimText) {
    y = drawSectionLabel(ctx, "Aim", y);
    y = drawWrappedSerif(ctx, aimText, ctx.box.innerLeft, y, ctx.box.innerWidth, 11, 14, "normal");
    y += 10;
  }

  if (result.theory?.trim()) {
    y = drawSectionLabel(ctx, "Theory", y);
    y = drawWrappedSerif(ctx, result.theory.trim(), ctx.box.innerLeft, y, ctx.box.innerWidth, 11, 14, "normal");
    y += 10;
  }

  if (result.algorithm?.trim()) {
    y = drawSectionLabel(ctx, "Algorithm", y);
    const algoLines = appendNumberedAlgorithmLines(result.algorithm);
    ctx.doc.setFont(FONT_SERIF, "normal");
    ctx.doc.setFontSize(11);
    ctx.doc.setTextColor(0, 0, 0);
    for (const line of algoLines) {
      if (y + 14 > ctx.box.innerBottom) y = addPageWithBorder(ctx);
      ctx.doc.text(line, ctx.box.innerLeft, y);
      y += 14;
    }
    y += 8;
  }

  if (result.code?.trim()) {
    y = drawSectionLabel(ctx, "Code", y);
    y = drawCodeBlock(ctx, result.code, y);
  }

  if (result.expectedOutput?.trim()) {
    y = drawSectionLabel(ctx, "Output:", y);
    const terminalText = buildTerminalSession(practicalNumber, language, result.expectedOutput);
    y = drawTerminalBlock(ctx, terminalText, y);
  }

  if (result.conclusion?.trim()) {
    y = drawSectionLabel(ctx, "Conclusion", y);
    drawWrappedSerif(
      ctx,
      result.conclusion.trim(),
      ctx.box.innerLeft,
      y,
      ctx.box.innerWidth,
      11,
      14,
      "normal"
    );
  }
}

/**
 * Stamps the branding logo on every page. jsPDF pages are independent canvases,
 * so this runs as a post-pass once all pages exist. The `alias` makes jsPDF
 * embed the image data once and reference it from each page.
 */
function drawLogoAllPages(doc: jsPDF, branding?: Branding) {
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
function drawFooterAllPages(doc: jsPDF, branding?: Branding) {
  const n = doc.getNumberOfPages();
  const w = doc.internal.pageSize.getWidth();
  const h = doc.internal.pageSize.getHeight();
  const rollNo = branding?.rollNo.trim() ?? "";

  for (let p = 1; p <= n; p++) {
    doc.setPage(p);
    doc.setFont(FONT_SERIF, "normal");
    doc.setTextColor(0, 0, 0);

    doc.setFontSize(10);
    doc.text(String(p), w / 2, h - 14, { align: "center" });

    if (rollNo) {
      doc.setFontSize(9);
      doc.text(rollNo, OUTER, h - 14);
    }
  }
}

function startPage(doc: jsPDF, pageW: number, pageH: number): LayoutCtx {
  const box = getContentBox(pageW, pageH);
  drawPageBorder(doc, box);
  return { doc, box, pageW, pageH };
}

/** Cover page: title, subject, language, count. TOC entries are filled in later
 *  (after body layout) via drawTableOfContents, since page numbers aren't known yet. */
function drawCoverPage(
  ctx: LayoutCtx,
  subject: string,
  language: PracticalLanguage,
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
  const subjectLines = ctx.doc.splitTextToSize(subject.trim() || "—", ctx.box.innerWidth - 40) as string[];
  for (const line of subjectLines) {
    ctx.doc.text(line, centerX, y, { align: "center" });
    y += 24;
  }
  y += 6;

  ctx.doc.setFont(FONT_SERIF, "normal");
  ctx.doc.setFontSize(12);
  ctx.doc.text(`Language: ${language}   •   ${count} Practical${count !== 1 ? "s" : ""}`, centerX, y, {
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
    const aimOneLine = entry.aim.replace(/\s+/g, " ").trim();
    let label = `${entry.practicalNumber}. ${aimOneLine}`;
    const lines = ctx.doc.splitTextToSize(label, aimMaxW) as string[];
    if (lines.length > 1) label = lines[0].replace(/\s+\S*$/, "") + "…";
    ctx.doc.text(label, ctx.box.innerLeft, y);
    ctx.doc.text(String(entry.page), pageColX, y, { align: "right" });
    y += 16;
  }
}

export function buildSinglePracticalPdf(
  subject: string,
  practicalNumber: number,
  result: PracticalResult,
  language: PracticalLanguage = "Python",
  branding?: Branding
): jsPDF {
  const doc = new jsPDF({ orientation: "p", unit: "pt", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const ctx = startPage(doc, pageW, pageH);
  drawPracticalBody(ctx, practicalNumber, `Practical - ${practicalNumber}`, language, result, subject);
  drawLogoAllPages(doc, branding);
  drawFooterAllPages(doc, branding);
  return doc;
}

export function buildCombinedLabManualPdf(
  subject: string,
  language: PracticalLanguage,
  items: { practicalNumber: number; result: PracticalResult }[],
  branding?: Branding
): jsPDF {
  const doc = new jsPDF({ orientation: "p", unit: "pt", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();

  // Page 1: cover. Bodies are rendered first so the TOC can reference real page numbers.
  const coverCtx = startPage(doc, pageW, pageH);
  const tocStartY = drawCoverPage(coverCtx, subject, language, items.length);

  const tocEntries: { practicalNumber: number; aim: string; page: number }[] = [];

  items.forEach((item) => {
    doc.addPage();
    const startPage_ = doc.getNumberOfPages();
    const ctx = startPage(doc, pageW, pageH);
    drawPracticalBody(
      ctx,
      item.practicalNumber,
      `Practical - ${item.practicalNumber}`,
      language,
      item.result,
      subject
    );
    tocEntries.push({
      practicalNumber: item.practicalNumber,
      aim: item.result.aim ?? "",
      page: startPage_
    });
  });

  doc.setPage(1);
  drawTableOfContents(coverCtx, tocStartY, tocEntries);

  drawLogoAllPages(doc, branding);
  drawFooterAllPages(doc, branding);
  return doc;
}
