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

  it("falls back to ide for ordinary programming languages", () => {
    expect(resolveEffectiveEnvironment("auto", "Python", "Data Structures")).toBe("ide");
    expect(resolveEffectiveEnvironment("auto", "Java", "")).toBe("ide");
  });
});

describe("isTerminalEnvironment", () => {
  it("is true only for linux/kali", () => {
    expect(isTerminalEnvironment("linux")).toBe(true);
    expect(isTerminalEnvironment("kali")).toBe(true);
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
