import mammoth from "mammoth";
import ExcelJS from "exceljs";
import AdmZip from "adm-zip";

/** Extensions accepted by the upload flow (client + server share this list). */
export const SUPPORTED_UPLOAD_EXTENSIONS = [
  ".pdf",
  ".docx",
  ".doc",
  ".pptx",
  ".ppt",
  ".csv",
  ".xlsx",
  ".txt",
  ".rtf",
  ".md",
  ".markdown",
  ".odt"
] as const;

// 4 MB for the same reason as the reference-PDF limit: Vercel rejects a
// serverless request body over ~4.5 MB with its own HTML 413 before any
// handler runs, so a larger advertised limit can never actually be honoured.
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024; // 4 MB

/** Zip-bomb guard: a 4 MB upload may not inflate past this, in total. */
const MAX_DECOMPRESSED_BYTES = 20 * 1024 * 1024;

/**
 * Rejects zip archives whose *declared* uncompressed sizes exceed the cap —
 * checked before any entry is inflated, so a tiny bomb never expands.
 * Callers that inflate individual entries must still verify actual sizes
 * (headers can lie), which checkedEntryData below does.
 */
function assertZipWithinBounds(zip: AdmZip): void {
  let declaredTotal = 0;
  for (const entry of zip.getEntries()) {
    declaredTotal += entry.header.size;
    if (entry.header.size > MAX_DECOMPRESSED_BYTES || declaredTotal > MAX_DECOMPRESSED_BYTES) {
      throw new Error("This archive expands too large to process safely.");
    }
  }
}

/** Inflates one entry and verifies the actual size matches the cap too. */
function checkedEntryData(entry: import("adm-zip").IZipEntry): Buffer {
  if (entry.header.size > MAX_DECOMPRESSED_BYTES) {
    throw new Error("This archive expands too large to process safely.");
  }
  const data = entry.getData();
  if (data.length > MAX_DECOMPRESSED_BYTES) {
    throw new Error("This archive expands too large to process safely.");
  }
  return data;
}

function stripXmlTags(xml: string): string {
  return xml
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

async function extractXlsxText(buffer: Buffer): Promise<string> {
  // XLSX is a zip too — pre-scan declared sizes before ExcelJS inflates
  // everything internally (it offers no decompression cap of its own).
  assertZipWithinBounds(new AdmZip(buffer));

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
  let fullText = "";
  workbook.eachSheet((worksheet) => {
    fullText += `--- Sheet: ${worksheet.name} ---\n`;
    worksheet.eachRow((row) => {
      const values = (row.values as unknown[])
        .slice(1) // exceljs row values are 1-indexed
        .map((v) => {
          if (v == null) return "";
          if (typeof v === "object" && "text" in (v as object)) return String((v as { text: unknown }).text);
          if (typeof v === "object" && "result" in (v as object)) return String((v as { result: unknown }).result ?? "");
          return String(v);
        });
      fullText += values.join(",") + "\n";
    });
  });
  return fullText;
}

function extractPptxText(buffer: Buffer): string {
  const zip = new AdmZip(buffer);
  assertZipWithinBounds(zip);
  const slideEntries = zip
    .getEntries()
    .filter((e) => /^ppt\/slides\/slide\d+\.xml$/.test(e.entryName))
    .sort((a, b) => {
      const na = Number(a.entryName.match(/slide(\d+)\.xml$/)?.[1] ?? 0);
      const nb = Number(b.entryName.match(/slide(\d+)\.xml$/)?.[1] ?? 0);
      return na - nb;
    });
  if (slideEntries.length === 0) {
    throw new Error("No slides found in this PowerPoint file.");
  }
  let fullText = "";
  for (const entry of slideEntries) {
    const xml = checkedEntryData(entry).toString("utf-8");
    // Text in PPTX slides lives in <a:t>...</a:t> runs.
    const runs = Array.from(xml.matchAll(/<a:t[^>]*>([\s\S]*?)<\/a:t>/g)).map((m) =>
      stripXmlTags(m[1])
    );
    const slideText = runs.filter((r) => r.length > 0).join(" ");
    if (slideText) fullText += slideText + "\n";
  }
  return fullText;
}

export async function extractTextFromFile(buffer: Buffer, filename: string): Promise<string> {
  const ext = filename.split(".").pop()?.toLowerCase();

  switch (ext) {
    case "txt":
    case "md":
    case "markdown":
    case "csv":
      return buffer.toString("utf-8");

    case "xlsx":
      return extractXlsxText(buffer);

    case "docx": {
      // Mammoth inflates the ZIP internally. Reject archives whose declared
      // expansion already exceeds the shared document cap before handing it off.
      assertZipWithinBounds(new AdmZip(buffer));
      const result = await mammoth.extractRawText({ buffer });
      return result.value;
    }

    case "pdf": {
      // Imported dynamically, INSIDE the case, on purpose. A top-level import
      // of a PDF library is what took this whole module — and therefore both
      // routes that reach it — down in production: pdf-parse@2 pulled
      // pdfjs-dist@5, which throws at module-initialisation time on a runtime
      // without Promise.withResolvers (Node < 22). That crash happened before
      // any handler ran, so Next served its HTML 500 page and callers got
      // `Unexpected token '<'` instead of JSON.
      //
      // unpdf bundles its own patched PDF.js (zero dependencies) and polyfills
      // Promise.withResolvers itself, so it does not have that failure mode.
      // Loading it here anyway keeps the blast radius of any future PDF-layer
      // failure inside this function's caller try/catch — a broken PDF parser
      // can then only fail PDF extraction, not docx/xlsx/pptx/txt, and never
      // the module load itself.
      const { extractText, getDocumentProxy } = await import("unpdf");
      const pdf = await getDocumentProxy(new Uint8Array(buffer));
      const { text } = await extractText(pdf, { mergePages: true });
      // mergePages:true yields a single string; the union covers the
      // per-page array form we don't ask for.
      return Array.isArray(text) ? text.join("\n") : text;
    }

    case "pptx": {
      try {
        return extractPptxText(buffer);
      } catch (err) {
        throw new Error("Failed to parse PPTX file: " + (err as Error).message);
      }
    }

    case "odt": {
      try {
        const zip = new AdmZip(buffer);
        assertZipWithinBounds(zip);
        const entry = zip.getEntry("content.xml");
        if (!entry) throw new Error("No content.xml found.");
        const contentXml = checkedEntryData(entry).toString("utf-8");
        return stripXmlTags(contentXml);
      } catch (err) {
        throw new Error("Failed to parse ODT file: " + (err as Error).message);
      }
    }

    case "rtf":
      return parseRtfText(buffer.toString("ascii"));

    case "doc":
    case "ppt":
      // Legacy binary formats: best-effort printable-string extraction.
      return extractBinaryStrings(buffer);

    default:
      throw new Error(`Unsupported file type: .${ext}`);
  }
}

/** Metadata/binary groups whose entire contents should be dropped. */
const RTF_SKIP_GROUPS = new Set(["fonttbl", "colortbl", "stylesheet", "info", "pict"]);

/**
 * Removes {\fonttbl...}, {\pict...}, {\*...} etc. groups with a single
 * brace-depth walk. (The previous nested-group regex was ReDoS-shaped:
 * crafted inputs with many unclosed groups made it backtrack explosively.)
 */
function stripRtfSkipGroups(rtf: string): string {
  let out = "";
  let i = 0;
  while (i < rtf.length) {
    if (rtf[i] === "{") {
      // Group opener: check the control word right after "{\" (or "{\*").
      const head = /^\{\\(\*|[a-z]+)/i.exec(rtf.slice(i, i + 16));
      if (head && (head[1] === "*" || RTF_SKIP_GROUPS.has(head[1].toLowerCase()))) {
        let depth = 0;
        while (i < rtf.length) {
          const ch = rtf[i];
          if (ch === "\\") {
            i += 2; // escaped character — never a group delimiter
            continue;
          }
          if (ch === "{") depth++;
          else if (ch === "}") {
            depth--;
            if (depth === 0) {
              i++;
              break;
            }
          }
          i++;
        }
        out += " ";
        continue;
      }
    }
    out += rtf[i];
    i++;
  }
  return out;
}

function parseRtfText(rtf: string): string {
  // Drop binary/metadata groups (fonts, colors, stylesheets, embedded data)
  // without eating regular text groups.
  let text = stripRtfSkipGroups(rtf);
  // Convert common escapes to characters.
  text = text.replace(/\\par[d]?\b/g, "\n").replace(/\\tab\b/g, "\t");
  // Remove remaining control words and braces, keep the text.
  text = text.replace(/\\[a-z]+-?\d* ?/gi, " ");
  text = text.replace(/[{}]/g, " ");
  return text.replace(/[^\S\n]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
}

function extractBinaryStrings(buffer: Buffer): string {
  let out = "";
  let currentString = "";
  for (let i = 0; i < buffer.length; i++) {
    const charCode = buffer[i];
    if (charCode >= 32 && charCode <= 126) {
      currentString += String.fromCharCode(charCode);
    } else if (charCode === 10 || charCode === 13) {
      if (currentString.trim().length > 4) {
        out += currentString.trim() + "\n";
      }
      currentString = "";
    } else {
      if (currentString.trim().length > 4) {
        out += currentString.trim() + " ";
      }
      currentString = "";
    }
  }
  if (currentString.trim().length > 4) {
    out += currentString.trim();
  }
  return out;
}
