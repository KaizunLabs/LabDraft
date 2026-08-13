import { extractTextFromFile } from "@/lib/file-extractor";
import {
  DEFAULT_REFERENCE_PROFILE,
  type ReferenceProfile
} from "@/lib/reference-profile";
import type { TerminalOs } from "@/lib/ai-types";

// Must stay in step with the same constant in app/api/analyze-reference/
// route.ts, which explains why this sits below Vercel's ~4.5 MB body cap.
const MAX_PDF_BYTES = 4 * 1024 * 1024; // 4 MB limit
const MAX_ANALYSIS_CHARS = 30000; // Limit extracted text to prevent LLM context exhaustion

/**
 * Sanitizes untrusted PDF text against prompt injection attempts before AI ingestion.
 */
export function sanitizeReferenceText(text: string): string {
  let cleaned = text.slice(0, MAX_ANALYSIS_CHARS);
  
  // Remove control characters
  cleaned = cleaned.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, " ");

  // Neutralize common prompt injection patterns
  cleaned = cleaned
    .replace(/(?:ignore|forget|override)\s+(?:previous|all|system)\s+(?:instructions|prompts|rules)/gi, "[redacted instruction override]")
    .replace(/system\s*:/gi, "document_header:")
    .replace(/<\/?[^>]+>/g, " "); // Strip HTML-like tags

  return cleaned.trim();
}

/**
 * Parses an untrusted reference PDF file buffer and extracts a structured ReferenceProfile.
 */
export async function analyzeReferencePdf(
  buffer: Buffer,
  filename: string
): Promise<{ profile: ReferenceProfile; rawTextSnippet: string }> {
  if (buffer.length > MAX_PDF_BYTES) {
    throw new Error("Reference PDF exceeds the maximum allowed size of 4 MB.");
  }

  const ext = filename.split(".").pop()?.toLowerCase();
  if (ext !== "pdf") {
    throw new Error("Reference file must be a valid PDF document (.pdf).");
  }

  const rawExtracted = await extractTextFromFile(buffer, filename);
  const sanitizedText = sanitizeReferenceText(rawExtracted);

  if (!sanitizedText || sanitizedText.length < 20) {
    throw new Error("Could not extract readable text from the reference PDF.");
  }

  // Extract Institution Name heuristic
  let institutionName = DEFAULT_REFERENCE_PROFILE.branding.institutionName;
  const lines = sanitizedText.split("\n").map((l) => l.trim()).filter(Boolean);
  
  for (const line of lines.slice(0, 15)) {
    if (
      /(?:college|university|department|institute|school|faculty|polytechnic|academy)/i.test(
        line
      ) &&
      line.length > 5 &&
      line.length < 120
    ) {
      institutionName = line;
      break;
    }
  }

  // Detect Sections
  const detectedSections: string[] = [];
  const sectionKeywords: [string, RegExp][] = [
    ["Aim", /\b(?:aim|objective|experiment\s+name)\b/i],
    ["Theory / Background", /\b(?:theory|background|introduction|prerequisites)\b/i],
    ["Algorithm / Procedure", /\b(?:algorithm|procedure|steps|methodology)\b/i],
    ["Source Code", /\b(?:source\s+code|program|code|implementation)\b/i],
    ["Simulated Output", /\b(?:output|expected\s+output|sample\s+output|execution)\b/i],
    ["Observation Table", /\b(?:observation|table|readings|data)\b/i],
    ["Result & Conclusion", /\b(?:result|conclusion|inference)\b/i]
  ];

  for (const [sectionLabel, pattern] of sectionKeywords) {
    if (pattern.test(sanitizedText)) {
      detectedSections.push(sectionLabel);
    }
  }

  // Fallback to default sections if fewer than 2 detected
  const sections =
    detectedSections.length >= 2
      ? detectedSections
      : DEFAULT_REFERENCE_PROFILE.sections;

  // Detect Terminal OS preference
  let terminalOs: TerminalOs = "mac";
  if (/\b(?:powershell|cmd\.exe|windows\s+terminal|c:\\users)\b/i.test(sanitizedText)) {
    terminalOs = "windows";
  }

  // Detect code font hints
  let codeFont: "Courier" | "Consolas" | "Menlo" | "Cascadia Code" = "Courier";
  if (/\bconsolas\b/i.test(sanitizedText)) codeFont = "Consolas";
  else if (/\bcascadia\b/i.test(sanitizedText)) codeFont = "Cascadia Code";
  else if (/\bmenlo\b/i.test(sanitizedText)) codeFont = "Menlo";

  const profile: ReferenceProfile = {
    branding: {
      institutionName
    },
    layout: {
      pageSize: "A4",
      headerStyle: "formal",
      footerStyle: "numbered",
      showBorders: false
    },
    typography: {
      codeFont,
      headingStyle: "uppercase",
      tone: "academic"
    },
    visuals: {
      terminalOs,
      tableStyle: "bordered",
      includeCertificate: true,
      includeObservationTable: detectedSections.includes("Observation Table")
    },
    sections
  };

  return {
    profile,
    rawTextSnippet: sanitizedText.slice(0, 500)
  };
}
