import { describe, expect, it, vi } from "vitest";
import { isTerminalEnvironment, resolveEffectiveEnvironment } from "@/lib/ai-types";

describe("resolveEffectiveEnvironment", () => {
  it("passes through an explicit ide/linux/kali selection unchanged", () => {
    expect(resolveEffectiveEnvironment("ide", "Kali Linux", "Cyber Security")).toBe("ide");
    expect(resolveEffectiveEnvironment("linux", "Python", "")).toBe("linux");
    expect(resolveEffectiveEnvironment("kali", "Python", "")).toBe("kali");
  });

  it("infers kali from the language/subject text when auto", () => {
    expect(resolveEffectiveEnvironment("auto", "Kali Linux", "")).toBe("kali");
    expect(resolveEffectiveEnvironment("auto", "Other", "Kali Linux Networking")).toBe("kali");
  });

  it("infers the specific shell from generic shell keywords when auto", () => {
    expect(resolveEffectiveEnvironment("auto", "Bash", "")).toBe("bash");
    expect(resolveEffectiveEnvironment("auto", "Other", "Linux Operating Systems")).toBe("linux");
  });

  it("infers linux for shells whose name has no word boundary before 'shell'", () => {
    // The regression this guards: `\bshell\b` cannot match inside
    // "powershell", so every PowerShell practical resolved to "ide" and the
    // Terminal style control never appeared for it.
    expect(resolveEffectiveEnvironment("auto", "PowerShell", "")).toBe("powershell");
    expect(resolveEffectiveEnvironment("auto", "Other", "Shell Scripting")).toBe("bash");
  });

  it("infers linux for the other shells the technology list offers", () => {
    expect(resolveEffectiveEnvironment("auto", "Terminal/Bash", "")).toBe("bash");
    expect(resolveEffectiveEnvironment("auto", "Linux Commands", "")).toBe("linux");
    expect(resolveEffectiveEnvironment("auto", "Other", "Command Prompt")).toBe("cmd");
    expect(resolveEffectiveEnvironment("auto", "Other", "zsh basics")).toBe("bash");
  });

  it("still prefers kali when both kali and a generic shell word appear", () => {
    expect(resolveEffectiveEnvironment("auto", "Terminal/Bash", "Kali Linux")).toBe("kali");
  });

  it("falls back to ide for ordinary programming languages", () => {
    expect(resolveEffectiveEnvironment("auto", "Python", "Data Structures")).toBe("ide");
    expect(resolveEffectiveEnvironment("auto", "Java", "")).toBe("ide");
  });

  it("does not treat a console application as a terminal practical", () => {
    // "Console Application" is a standard C#/Java IDE practical. Widening the
    // shell match to cover PowerShell must not drag these in with it.
    expect(resolveEffectiveEnvironment("auto", "C#", "Console Application")).toBe("ide");
    expect(resolveEffectiveEnvironment("auto", "Java", "Console Based Banking System")).toBe("ide");
  });

  it("preserves specific shell selections", () => {
    expect(resolveEffectiveEnvironment("powershell", "Python", "")).toBe("powershell");
    expect(resolveEffectiveEnvironment("cmd", "Python", "")).toBe("cmd");
    expect(resolveEffectiveEnvironment("bash", "Python", "")).toBe("bash");
    expect(resolveEffectiveEnvironment("terminal", "Python", "")).toBe("terminal");
  });
});

describe("isTerminalEnvironment", () => {
  it("is true for all terminal and shell environments and false for ide", () => {
    expect(isTerminalEnvironment("linux")).toBe(true);
    expect(isTerminalEnvironment("kali")).toBe(true);
    expect(isTerminalEnvironment("bash")).toBe(true);
    expect(isTerminalEnvironment("powershell")).toBe(true);
    expect(isTerminalEnvironment("cmd")).toBe(true);
    expect(isTerminalEnvironment("terminal")).toBe(true);
    expect(isTerminalEnvironment("ide")).toBe(false);
  });
});

vi.mock("@/lib/ai/client", () => ({
  generateParsed: vi.fn()
}));

import { generateParsed } from "@/lib/ai/client";

describe("POST /api/generate — terminal environment steps", () => {
  function makeRequest(body: unknown, ip: string): Request {
    return new Request("http://localhost/api/generate", {
      method: "POST",
      headers: { "content-type": "application/json", "x-real-ip": ip },
      body: JSON.stringify(body)
    });
  }

  it("requests a steps[] schema and returns TerminalStep[] for a kali environment", async () => {
    const { POST } = await import("@/app/api/generate/route");

    vi.mocked(generateParsed).mockImplementationOnce(async (prompt, _opts, parse) => {
      // The prompt must ask for "steps", never "expectedOutput", for this request.
      expect(prompt).toContain('"steps"');
      expect(prompt).not.toContain('"expectedOutput"');
      const raw = JSON.stringify({
        aim: "To scan a target host for open ports using nmap.",
        steps: [
          { command: "nmap -sV 192.168.1.5", observation: "PORT   STATE SERVICE\n22/tcp open  ssh", screenshotHint: "nmap scan summary" },
          { command: "cat scan.log", observation: "scan completed in 4.21s", screenshotHint: null }
        ]
      });
      const parsed = parse(raw);
      return parsed !== null ? { ok: true, data: parsed } : { ok: false, timedOut: false };
    });

    const res = await POST(
      makeRequest(
        {
          subject: "Cyber Security",
          practicalNumber: 1,
          aim: "To scan a target host for open ports using nmap.",
          language: "Other",
          sections: ["aim", "output"],
          environment: "kali"
        },
        "203.0.113.20"
      )
    );

    expect(res.status).toBe(200);
    const body = (await res.json()) as { steps?: { command: string }[]; expectedOutput?: string };
    expect(body.expectedOutput).toBeUndefined();
    expect(body.steps).toHaveLength(2);
    expect(body.steps?.[0].command).toBe("nmap -sV 192.168.1.5");
  });

  it("attaches a validated tool-native screenshot spec and drops a malformed one", async () => {
    const { POST } = await import("@/app/api/generate/route");

    vi.mocked(generateParsed).mockImplementationOnce(async (_prompt, _opts, parse) => {
      const raw = JSON.stringify({
        aim: "Scan and decompile.",
        steps: [
          {
            command: "nmap -sV 10.0.0.5",
            observation: "PORT   STATE SERVICE",
            screenshotHint: "nmap scan summary",
            screenshot: {
              tool: "nmap",
              target: "10.0.0.5",
              startedAt: "2024-01-15 14:23 UTC",
              elapsed: "3.9s",
              ports: [{ port: 22, state: "open", service: "ssh", version: "OpenSSH 8.9" }]
            }
          },
          {
            command: "jadx app.apk",
            observation: "decompiled 1 class",
            screenshotHint: "jadx output",
            screenshot: { tool: "jadx", className: "" } // malformed -> dropped
          }
        ]
      });
      const parsed = parse(raw);
      return parsed !== null ? { ok: true, data: parsed } : { ok: false, timedOut: false };
    });

    const res = await POST(
      makeRequest(
        {
          subject: "Cyber Security",
          practicalNumber: 1,
          aim: "Scan and decompile.",
          language: "Other",
          sections: ["aim", "output"],
          environment: "kali"
        },
        "203.0.113.22"
      )
    );

    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      steps?: { screenshot?: { tool: string } | null }[];
    };
    expect(body.steps?.[0].screenshot?.tool).toBe("nmap");
    // Malformed screenshot is dropped to null, but the step itself survives.
    expect(body.steps?.[1].screenshot ?? null).toBeNull();
  });

  it("keeps the existing expectedOutput shape for an ide environment (non-regression)", async () => {
    const { POST } = await import("@/app/api/generate/route");

    vi.mocked(generateParsed).mockImplementationOnce(async (prompt, _opts, parse) => {
      expect(prompt).toContain('"expectedOutput"');
      expect(prompt).not.toContain('"steps"');
      const raw = JSON.stringify({
        aim: "To implement a stack using arrays.",
        expectedOutput: "Pushed: 10\nPushed: 20\nPopped: 20"
      });
      const parsed = parse(raw);
      return parsed !== null ? { ok: true, data: parsed } : { ok: false, timedOut: false };
    });

    const res = await POST(
      makeRequest(
        {
          subject: "Data Structures",
          practicalNumber: 1,
          aim: "To implement a stack using arrays.",
          language: "Python",
          sections: ["aim", "output"]
        },
        "203.0.113.21"
      )
    );

    expect(res.status).toBe(200);
    const body = (await res.json()) as { steps?: unknown; expectedOutput?: string };
    expect(body.steps).toBeUndefined();
    expect(body.expectedOutput).toBe("Pushed: 10\nPushed: 20\nPopped: 20");
  });

  it("requires real runtime input for a calculator in auto mode", async () => {
    const { POST } = await import("@/app/api/generate/route");

    vi.mocked(generateParsed).mockImplementationOnce(async (prompt, _opts, parse) => {
      expect(prompt).toContain('"verificationInput"');
      expect(prompt).toContain("Do not replace user input with hard-coded operands");
      const parsed = parse(JSON.stringify({
        aim: "Build an interactive calculator.",
        code: "import java.util.Scanner; class Main { public static void main(String[] args) { Scanner in = new Scanner(System.in); System.out.println(in.nextInt() + in.nextInt()); } }",
        verificationInput: "12\n7"
      }));
      return parsed !== null ? { ok: true, data: parsed } : { ok: false, timedOut: false };
    });

    const response = await POST(
      makeRequest(
        {
          subject: "Java Programming",
          practicalNumber: 1,
          aim: "Build a complex calculator in Java.",
          language: "Java",
          sections: ["aim", "code"],
          programInputMode: "auto"
        },
        "203.0.113.24"
      )
    );

    expect(response.status).toBe(200);
    const body = (await response.json()) as { code?: string; verificationInput?: string };
    expect(body.code).toContain("Scanner");
    expect(body.verificationInput).toBeUndefined();
  });
});


describe("silent terminal output regression", () => {
  it("accepts explicit empty stdin/stdout in terminal analysis without accepting missing fields", async () => {
    const { POST } = await import("@/app/api/generate/route");
    const analysis = {
      aim: "Document a safe local directory workflow.",
      algorithm: "1. Create a local directory.\n2. List the directory contents.",
      steps: [{ command: "mkdir lab_notes", observation: "" }],
      assumptions: ["Local writable workspace."],
      complexityAnalysis: [{ algorithm: "Directory creation", time: "O(1)", auxiliarySpace: "O(1)", outputSpace: "O(1)" }],
      testCases: [
        { scenario: "Silent success", input: "mkdir lab_notes", expected: "" },
        { scenario: "No stdin", input: "", expected: "lab_notes" },
        { scenario: "Missing parent", input: "mkdir missing/lab_notes", expected: "No such file or directory" }
      ]
    };
    vi.mocked(generateParsed).mockImplementationOnce(async (_prompt, _options, parse) => {
      const parsed = parse(JSON.stringify(analysis));
      expect(parsed).not.toBeNull();
      expect(parse(JSON.stringify({ ...analysis, testCases: analysis.testCases.map((row) => ({ ...row, expected: null })) }))).toBeNull();
      return parsed ? { ok: true, data: parsed } : { ok: false, timedOut: false };
    });
    const response = await POST(new Request("http://localhost/api/generate", {
      method: "POST",
      headers: { "content-type": "application/json", "x-real-ip": "198.51.100.240" },
      body: JSON.stringify({ subject: "Kali Linux", language: "Bash / Shell", environment: "kali", practicalNumber: 1, aim: analysis.aim, sections: ["aim", "algorithm", "output"] })
    }));
    expect(response.status).toBe(200);
    const result = await response.json();
    expect(result.testCases[0].expected).toBe("");
    expect(result.testCases[1].input).toBe("");
    expect(result.outputVerification.status).toBe("unverified");
  });

  it.each([
    ["Kali Linux", "Bash / Shell", "auto"],
    ["Linux Operating Systems", "Shell", "auto"],
    ["Bash Scripting", "Bash / Shell", "auto"],
    ["Linux", "Bash / Shell", "linux"],
    ["Kali Linux", "Bash / Shell", "kali"],
    ["Bash", "Bash / Shell", "bash"],
    ["PowerShell", "PowerShell", "powershell"],
    ["CMD", "CMD", "cmd"]
  ])("accepts silent commands for %s / %s / %s", async (subject, language, environment) => {
    const { POST } = await import("@/app/api/generate/route");
    vi.mocked(generateParsed).mockImplementationOnce(async (_prompt, _options, parse) => {
      const parsed = parse(JSON.stringify({ aim: "Create a directory locally.", steps: [{ command: "mkdir lab_notes", observation: "" }] }));
      expect(parsed).not.toBeNull();
      return parsed ? { ok: true, data: parsed } : { ok: false, timedOut: false };
    });
    const response = await POST(new Request("http://localhost/api/generate", { method: "POST", headers: { "content-type": "application/json", "x-real-ip": `198.51.100.${environment === "auto" ? subject.length : environment.length}` }, body: JSON.stringify({ subject, language, environment, practicalNumber: 1, aim: `Create a directory locally in ${subject}.`, sections: ["aim", "output"] }) }));
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.steps[0].observation).toBe("");
    expect(body.execution).toBeUndefined();
    expect(body.outputVerification.status).toBe("unverified");
  });

  it.each(["accurate", "fast"] as const)("generates five silent-command items in %s mode", async (mode) => {
    const { POST } = await import("@/app/api/generate/route");
    const { runBulkJob } = await import("@/lib/practicals/bulk-runner");
    vi.mocked(generateParsed).mockImplementation(async (_prompt, _options, parse) => {
      const parsed = parse(JSON.stringify({ aim: "Create a directory locally.", steps: [{ command: "mkdir lab_notes", observation: "" }, { command: "ls", observation: "lab_notes" }] }));
      return parsed ? { ok: true, data: parsed } : { ok: false, timedOut: false };
    });
    const summary = await runBulkJob({ mode, chunks: Array.from({ length: 5 }, (_, index) => ({ index, item: index })), sleep: async () => {}, runOne: async (index) => {
      const response = await POST(new Request("http://localhost/api/generate", { method: "POST", headers: { "content-type": "application/json", "x-real-ip": `192.0.2.${index + (mode === "fast" ? 100 : 110)}` }, body: JSON.stringify({ subject: "Linux", language: "Bash", environment: "linux", practicalNumber: index + 1, aim: "Create a directory locally.", sections: ["aim", "output"], bulkIndex: index, bulkTotal: 5, bulkMode: mode }) }));
      expect(response.status).toBe(200);
      return response.json();
    } });
    expect(summary.failures).toEqual([]);
    expect(summary.results.map((item) => item.index)).toEqual([0, 1, 2, 3, 4]);
    vi.mocked(generateParsed).mockReset();
  });
});
