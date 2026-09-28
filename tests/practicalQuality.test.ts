import { describe, expect, it } from "vitest";

import {
  reconcilePracticalTitle,
  validateToolDependentPractical
} from "@/lib/practical-quality";
import type { PracticalResult } from "@/lib/ai-types";

describe("practical truth and consistency", () => {
  it("marks generated terminal transcripts as unverified expected examples", () => {
    const result: PracticalResult = {
      problemStatement: "Inspect HTTP response headers with curl",
      title: "Inspect HTTP headers",
      steps: [{ command: "curl -I https://example.test", observation: "HTTP/1.1 200 OK", screenshotHint: null }]
    };

    expect(validateToolDependentPractical(result)).toEqual([]);
    expect(result.outputVerification).toMatchObject({ status: "unverified", engine: "model" });
    expect(result.outputVerification?.note).toContain("not observed");
  });

  it("rejects separate Metasploit state commands that cannot share a console session", () => {
    const result: PracticalResult = {
      steps: [
        { command: 'msfconsole -q -x "use exploit/multi/handler; exit"', observation: "Module selected", screenshotHint: null },
        { command: "set PAYLOAD android/meterpreter/reverse_tcp", observation: "PAYLOAD set", screenshotHint: null }
      ]
    };

    expect(validateToolDependentPractical(result).map((issue) => issue.code)).toContain("split-metasploit-session");
  });

  it("does not accept HTTP 200 or fabricated shell text as exploitation proof", () => {
    const result: PracticalResult = {
      steps: [{ command: "curl https://example.test/run", observation: "HTTP/1.1 200 OK\nCommand executed successfully; shell obtained", screenshotHint: null }]
    };

    const codes = validateToolDependentPractical(result).map((issue) => issue.code);
    expect(codes).toContain("http-status-as-proof");
    expect(codes).toContain("fabricated-success-claim");
  });

  it("rejects a success conclusion when the only evidence is simulated", () => {
    const result: PracticalResult = {
      steps: [{ command: "printf 'simulation only'", observation: "simulation only", screenshotHint: null }],
      conclusion: "The target was successfully exploited and a shell was obtained."
    };

    expect(validateToolDependentPractical(result).map((issue) => issue.code)).toContain("fabricated-success-claim");
  });

  it("replaces a clearly unrelated title from the server-owned problem statement", () => {
    const result: PracticalResult = {
      title: "Binary Search Tree Traversal",
      problemStatement: "Capture and inspect HTTP traffic using Wireshark filters"
    };

    reconcilePracticalTitle(result);
    expect(result.title).toBe("Capture and inspect HTTP traffic using Wireshark filters");
  });
});
