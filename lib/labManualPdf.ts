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
  // "_" as the idle cursor: "█" is outside WinAnsi and prints as garbage in
  // jsPDF's built-in Courier.
  return `${ps}> ${cmd}\n${body}\n${ps}> _`;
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

/** Width of one Courier glyph in doc units (pt). getStringUnitWidth returns
 *  em units (width / font size), so scale by font size / scaleFactor — an
 *  extra /1000 here once made the threshold ~86k chars and disabled wrapping
 *  entirely, letting lines run past the page border. */
function monoCharWidth(doc: jsPDF, monoSize: number): number {
  return (doc.getStringUnitWidth("M") * monoSize) / doc.internal.scaleFactor;
}

function wrapCodeLines(doc: jsPDF, code: string, maxW: number, monoSize: number): string[] {
  doc.setFont(FONT_MONO, "normal");
  doc.setFontSize(monoSize);
  const out: string[] = [];
  const maxChars = Math.max(1, Math.floor(maxW / monoCharWidth(doc, monoSize)));
  const rows = code.split(/\r?\n/);
  for (const row of rows) {
    if (row.trim() === "") {
      out.push("");
    } else if (row.length <= maxChars) {
      out.push(row);
    } else {
      for (let i = 0; i < row.length; i += maxChars) {
        out.push(row.slice(i, i + maxChars));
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
  const maxChars = Math.max(1, Math.floor(maxW / monoCharWidth(doc, monoSize)));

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
    for (const line of algoLines) {
      y = drawWrappedSerif(ctx, line, ctx.box.innerLeft, y, ctx.box.innerWidth, 11, 14, "normal");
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
      doc.text(`Roll/Enrollment no. - ${rollNo}`, OUTER, h - 14);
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
  const institution = branding?.institution.trim() ?? "";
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

  const rollNo = branding?.rollNo.trim() ?? "";
  const statement =
    `This is to certify that Mr./Ms. ______________________________________ ` +
    `Enrollment No. ${rollNo || "____________________"} of ________________________ Department ` +
    `has satisfactorily completed the practical work in ` +
    `${subject.trim() || "________________________________"} as prescribed by the institution ` +
    `during the academic year 20____ - 20____.`;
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
    drawBlankLine(ctx, cx, signY, 62);
    ctx.doc.text(label, cx, signY + 16, { align: "center" });
  });
}

type IndexEntry = { practicalNumber: number; aim: string; page: number };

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

  // The title column is much narrower now that Date/Remarks reserve space
  // for handwritten fill-in, so long aims wrap more — give short manuals
  // (fewer rows competing for page height) extra lines before truncating.
  const maxTitleLines = entries.length > 14 ? 1 : entries.length > 8 ? 2 : 3;
  const bodyFontSize = 9.5;
  const lineH = 12;
  const rowBounds: number[] = [y];

  ctx.doc.setFont(FONT_SERIF, "normal");
  ctx.doc.setFontSize(bodyFontSize);
  entries.forEach((entry, i) => {
    const title = entry.aim.replace(/\s+/g, " ").trim() || "—";
    let lines = ctx.doc.splitTextToSize(title, titleW - 20) as string[];
    if (lines.length > maxTitleLines) {
      lines = lines.slice(0, maxTitleLines);
      lines[maxTitleLines - 1] = lines[maxTitleLines - 1].replace(/\s+\S*$/, "") + " …";
    }
    const rowH = 10 + lines.length * lineH;
    if (y + rowH > ctx.box.innerBottom) return; // capped by bulk limit; stay on the page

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
  language: PracticalLanguage = "Python",
  branding?: Branding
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
  drawPracticalBody(ctx, practicalNumber, `Practical - ${practicalNumber}`, language, result, subject);

  if (indexPage !== null) {
    doc.setPage(indexPage);
    drawIndexPage(ctx, [{ practicalNumber, aim: result.aim ?? "", page: bodyStartPage }]);
  }

  drawLogoAllPages(doc, branding, certPage);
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

  // Page 1: cover. Bodies are rendered first so the TOC/index can reference
  // real page numbers; reserved front-matter pages are back-filled afterwards.
  const coverCtx = startPage(doc, pageW, pageH);
  const tocStartY = drawCoverPage(coverCtx, subject, language, items.length);

  let certPage: number | null = null;
  let indexPage: number | null = null;

  if (branding?.includeCertificate) {
    doc.addPage();
    const certCtx = startPage(doc, pageW, pageH);
    drawCertificatePage(certCtx, branding, subject);
    certPage = doc.getNumberOfPages();
  }
  if (branding?.includeIndex) {
    doc.addPage();
    startPage(doc, pageW, pageH); // border only; table back-filled after layout
    indexPage = doc.getNumberOfPages();
  }

  const tocEntries: IndexEntry[] = [];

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

  if (indexPage !== null) {
    // The dedicated index page replaces the cover's inline TOC.
    doc.setPage(indexPage);
    drawIndexPage(coverCtx, tocEntries);
  } else {
    doc.setPage(1);
    drawTableOfContents(coverCtx, tocStartY, tocEntries);
  }

  drawLogoAllPages(doc, branding, certPage);
  drawFooterAllPages(doc, branding);
  return doc;
}
