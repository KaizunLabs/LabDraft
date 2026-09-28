import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import type { PracticalResult } from "../lib/ai-types";
import type { Branding } from "../lib/branding";
import { buildCombinedLabManualPdfResponsive } from "../lib/labManualPdf";
import { summarizeBulkCompletion } from "../lib/practicals/bulk-completion";

const requested = [
  "Meterpreter anti-forensics",
  "The getdesktop and keystroke sniffing",
  "Interacting with the Windows registry",
  "Meterpreter API and mixins",
  "Injecting VNC server remotely",
  "Enabling Remote Desktop",
  "Exploiting a Linux server",
  "Exploiting a Windows machine",
  "Exploiting common network services",
  "Bypassing antivirus and IDS/IPS"
];

function safeResult(title: string, practicalNumber: number): PracticalResult {
  return {
    title,
    problemStatement: title,
    aim: `To study ${title.toLowerCase()} as a controlled, authorized-lab workflow without contacting a real target.`,
    theory:
      "This deterministic safety fixture tests document completeness, ordering, and evidence labels. " +
      "Its transcript is illustrative and does not prove that a command ran or a target changed state.",
    algorithm: [
      "1. Confirm written authorization and isolate the lab environment.",
      "2. Record the intended observation and the evidence needed to support it.",
      "3. Use an inert local marker and label its output simulated and unverified."
    ].join("\n"),
    assumptions: [
      "No real host, service, credential, payload, session, registry, desktop, antivirus, IDS, or IPS is contacted or modified."
    ],
    testCases: [
      {
        scenario: "Safe fixture identity",
        input: `Practical ${practicalNumber}`,
        expected: "The original practical number and title remain present.",
        count: "1"
      },
      {
        scenario: "Truth label",
        input: "Generated transcript",
        expected: "Output is labelled not runtime verified.",
        count: "1"
      }
    ],
    steps: [
      {
        command: `printf '%s\\n' 'LAB-SIMULATION practical-${practicalNumber}'`,
        observation: `LAB-SIMULATION practical-${practicalNumber}`,
        screenshotHint: null
      }
    ],
    outputVerification: {
      status: "unverified",
      engine: "model",
      note: "Generated example transcript — not observed from a live target or runtime. Verify commands and results in an authorized lab before submission."
    },
    conclusion:
      "This fixture illustrates LabDraft's completeness, ordering, and evidence-label behavior. It does not establish exploitation, command execution, session creation, or any target-side effect."
  };
}

const items = requested.map((title, index) => ({
  practicalNumber: index + 1,
  result: safeResult(title, index + 1)
}));
const completion = summarizeBulkCompletion(
  items.map(({ practicalNumber }) => ({ number: practicalNumber })),
  items,
  []
);
assert.equal(completion.complete, true);
assert.deepEqual(items.map((item) => item.practicalNumber), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);

const branding: Branding = {
  logoDataUrl: null,
  logoW: 0,
  logoH: 0,
  logoFormat: "PNG",
  rollNo: "",
  institution: "LabDraft deterministic regression fixture",
  studentName: "",
  department: "",
  academicYear: "",
  submissionDate: "",
  includeCertificate: false,
  includeIndex: true
};

const pdf = await buildCombinedLabManualPdfResponsive(
  "Metasploit Framework Workshop - Safe Regression Fixture",
  "Terminal/Bash",
  items,
  branding,
  undefined,
  "kali",
  undefined,
  "mac"
);
const outputDirectory = join(process.cwd(), "output", "pdf");
mkdirSync(outputDirectory, { recursive: true });
const destination = join(outputDirectory, "LabDraft_MFW_10_Practical_Safe_Regression_v2.0.3.pdf");
writeFileSync(destination, Buffer.from(pdf.output("arraybuffer")));
console.log(JSON.stringify({ destination, pages: pdf.getNumberOfPages(), completion }));
