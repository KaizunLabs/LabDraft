import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/ai/client", () => ({ generateParsed: vi.fn() }));
vi.mock("@/lib/piston", () => ({ executeInSandbox: vi.fn() }));

import { generateParsed } from "@/lib/ai/client";
import { executeInSandbox } from "@/lib/piston";

const candidate = {
  title: "Recursive Backtracking Algorithms",
  aim: "Generate subsets with a recursive program.",
  algorithm: "1. Record the current subset.\n2. Try each remaining value.\n3. Undo the choice before trying the next.",
  code: 'public class Main { public static void main(String[] args) { System.out.println("actual"); } }',
  expectedOutput: "model guessed a different sequence",
  assumptions: ["Input values may contain duplicates."],
  complexityAnalysis: [{ algorithm: "Subsets", time: "O(n 2^n)", auxiliarySpace: "O(n)", outputSpace: "O(n 2^n)" }],
  testCases: [
    { scenario: "Normal", input: "[1,2,3]", expected: "8 subsets", count: "8" },
    { scenario: "Duplicate", input: "[1,1,2]", expected: "6 unique subsets", count: "6" },
    { scenario: "Empty", input: "[]", expected: "one empty subset", count: "1" }
  ]
};

let requestNumber = 0;
function request(): Request {
  requestNumber += 1;
  return new Request("http://localhost/api/generate", {
    method: "POST",
    headers: { "content-type": "application/json", "x-real-ip": `198.51.100.${requestNumber}` },
    body: JSON.stringify({
      subject: "Design and Analysis of Algorithms",
      practicalNumber: 1,
      aim: "Generate subsets using backtracking",
      language: "Java",
      sections: ["aim", "algorithm", "code", "output"],
      environment: "ide"
    })
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(generateParsed).mockImplementation(async (_prompt, _options, parse) => {
    const parsed = parse(JSON.stringify(candidate));
    return parsed ? { ok: true, data: parsed } : { ok: false, timedOut: false };
  });
});

describe("DAA output verification", () => {
  it("replaces a conflicting model sequence with successful sandbox stdout", async () => {
    vi.mocked(executeInSandbox).mockResolvedValue({ status: "success", output: "actual" });
    const { POST } = await import("@/app/api/generate/route");
    const response = await POST(request());
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.expectedOutput).toBe("actual");
    expect(body.outputVerification).toMatchObject({ status: "verified", engine: "sandbox" });
    expect(body.complexityAnalysis).toHaveLength(1);
    expect(body.testCases).toHaveLength(3);
  });

  it("labels unexecuted output honestly when the executor is unavailable", async () => {
    vi.mocked(executeInSandbox).mockResolvedValue({ status: "unavailable" });
    const { POST } = await import("@/app/api/generate/route");
    const response = await POST(request());
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.expectedOutput).toBe(candidate.expectedOutput);
    expect(body.outputVerification).toMatchObject({ status: "unverified", engine: "model" });
  });

  it("does not export compiler diagnostics as program output", async () => {
    vi.mocked(executeInSandbox).mockResolvedValue({ status: "compile_error", diagnostics: "javac: syntax error" });
    const { POST } = await import("@/app/api/generate/route");
    const response = await POST(request());
    expect(response.status).toBe(502);
    expect(await response.text()).not.toContain("javac: syntax error");
  });
});
