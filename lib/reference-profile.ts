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
