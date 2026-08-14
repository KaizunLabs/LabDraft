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

  it("infers linux from generic shell keywords when auto", () => {
    expect(resolveEffectiveEnvironment("auto", "Bash", "")).toBe("linux");
    expect(resolveEffectiveEnvironment("auto", "Other", "Linux Operating Systems")).toBe("linux");
  });

  it("infers linux for shells whose name has no word boundary before 'shell'", () => {
    // The regression this guards: `\bshell\b` cannot match inside
    // "powershell", so every PowerShell practical resolved to "ide" and the
    // Terminal style control never appeared for it.
    expect(resolveEffectiveEnvironment("auto", "PowerShell", "")).toBe("linux");
    expect(resolveEffectiveEnvironment("auto", "Other", "Shell Scripting")).toBe("linux");
  });

  it("infers linux for the other shells the technology list offers", () => {
    expect(resolveEffectiveEnvironment("auto", "Terminal/Bash", "")).toBe("linux");
    expect(resolveEffectiveEnvironment("auto", "Linux Commands", "")).toBe("linux");
    expect(resolveEffectiveEnvironment("auto", "Other", "Command Prompt")).toBe("linux");
    expect(resolveEffectiveEnvironment("auto", "Other", "zsh basics")).toBe("linux");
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

  it("resolves specific shell selections (powershell, cmd, bash, terminal) to linux terminal output", () => {
    expect(resolveEffectiveEnvironment("powershell", "Python", "")).toBe("linux");
    expect(resolveEffectiveEnvironment("cmd", "Python", "")).toBe("linux");
    expect(resolveEffectiveEnvironment("bash", "Python", "")).toBe("linux");
    expect(resolveEffectiveEnvironment("terminal", "Python", "")).toBe("linux");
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
});
