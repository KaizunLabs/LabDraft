import type { TerminalOs } from "@/lib/ai-types";

/**
 * Structured Reference Profile extracted from a college / institution sample PDF.
 * Captures document layout, branding, typography, section structure, and visual style.
 */
export type ReferenceProfile = {
  /** Institution / College Branding */
  branding: {
    institutionName: string;
    department?: string;
    courseCode?: string;
    headerTitle?: string;
  };
  /** Page Layout Configuration */
  layout: {
    pageSize: "A4" | "Letter";
    headerStyle: "formal" | "minimal" | "boxed";
    footerStyle: "numbered" | "minimal" | "full";
    showBorders: boolean;
  };
  /** Typography Characteristics */
  typography: {
    codeFont: "Courier" | "Consolas" | "Menlo" | "Cascadia Code";
    headingStyle: "uppercase" | "titlecase" | "bold";
    tone: "academic" | "technical" | "concise";
  };
  /** Visual Element & Terminal Style */
  visuals: {
    terminalOs: TerminalOs;
    tableStyle: "bordered" | "striped" | "plain";
    includeCertificate: boolean;
    includeObservationTable: boolean;
  };
  /** Detected Section Structure */
  sections: string[];
};

export const DEFAULT_REFERENCE_PROFILE: ReferenceProfile = {
  branding: {
    institutionName: "Department of Computer Science & Engineering"
  },
  layout: {
    pageSize: "A4",
    headerStyle: "formal",
    footerStyle: "numbered",
    showBorders: false
  },
  typography: {
    codeFont: "Courier",
    headingStyle: "uppercase",
    tone: "academic"
  },
  visuals: {
    terminalOs: "mac",
    tableStyle: "bordered",
    includeCertificate: true,
    includeObservationTable: true
  },
  sections: [
    "Aim",
    "Theory / Background",
    "Algorithm / Steps",
    "Source Code",
    "Simulated Output",
    "Result & Conclusion"
  ]
};

export function isReferenceProfile(val: unknown): val is ReferenceProfile {
  if (!val || typeof val !== "object") return false;
  const p = val as ReferenceProfile;
  return (
    typeof p.branding === "object" &&
    typeof p.branding?.institutionName === "string" &&
    typeof p.layout === "object" &&
    Array.isArray(p.sections)
  );
}

/**
 * Produces a concise, non-bloating prompt hint for AI generation from a ReferenceProfile.
 * Keeps token overhead minimal while informing structural section preferences.
 */
export function buildReferenceProfilePromptHint(profile: ReferenceProfile | undefined): string | undefined {
  if (!profile || !isReferenceProfile(profile)) return undefined;

  const hints: string[] = [];
  if (profile.branding.institutionName) {
    hints.push(`Target Institution Format: ${profile.branding.institutionName}`);
  }
  if (profile.typography.tone) {
    hints.push(`Tone: ${profile.typography.tone}`);
  }
  if (profile.sections && profile.sections.length > 0) {
    hints.push(`Preferred Sections: ${profile.sections.join(", ")}`);
  }

  return hints.length > 0 ? `[Reference Format Guidance: ${hints.join(" | ")}]` : undefined;
}
