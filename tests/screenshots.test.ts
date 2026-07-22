import { describe, expect, it } from "vitest";
import type { ScreenshotSpec, TerminalStep } from "@/lib/ai-types";
import { buildSkinHtml } from "@/lib/screenshots/skins";
import {
  deriveTerminalSpec,
  parseScreenshotSpec,
  resolveStepScreenshotSpec
} from "@/lib/screenshots/spec";

const SAMPLES: ScreenshotSpec[] = [
  { tool: "terminal", variant: "kali", command: "whoami", stdout: "kali" },
  { tool: "terminal", variant: "linux", command: "uname -a", stdout: "Linux host 6.1.0" },
  {
    tool: "nmap",
    target: "192.168.1.5",
    startedAt: "2024-01-15 14:23 UTC",
    elapsed: "4.21 seconds",
    ports: [
      { port: 22, state: "open", service: "ssh", version: "OpenSSH 8.9p1" },
      { port: 80, state: "open", service: "http", version: "Apache httpd 2.4.58" }
    ]
  },
  {
    tool: "jadx",
    className: "com.example.app.MainActivity",
    packageTree: ["com.example.app", "MainActivity", "Utils"],
    decompiledJava: "public class MainActivity {\n    // entry point\n    void onCreate() {}\n}"
  },
  {
    tool: "wireshark",
    filter: "tcp.port == 80",
    packets: [
      { no: 1, time: "0.000000", src: "192.168.1.5", dst: "192.168.1.1", proto: "TCP", length: 74, info: "SYN" },
      { no: 2, time: "0.000210", src: "192.168.1.1", dst: "192.168.1.5", proto: "HTTP", length: 512, info: "GET /" }
    ]
  },
  { tool: "metasploit", command: "use exploit/multi/handler", output: "[*] Using configured payload" },
  {
    tool: "burp",
    host: "example.com",
    method: "GET",
    path: "/login",
    requestRaw: "GET /login HTTP/1.1\nHost: example.com",
    responseRaw: "HTTP/1.1 200 OK\nContent-Type: text/html"
  }
];

describe("buildSkinHtml", () => {
  it("renders non-empty HTML for every tool skin without throwing", () => {
    for (const spec of SAMPLES) {
      const { html, width } = buildSkinHtml(spec);
      expect(typeof html).toBe("string");
      expect(html.length).toBeGreaterThan(100);
      expect(width).toBeGreaterThan(100);
    }
  });

  it("is deterministic — identical spec yields identical HTML (backs the render cache)", () => {
    const a = buildSkinHtml(SAMPLES[2]);
    const b = buildSkinHtml(SAMPLES[2]);
    expect(a.html).toBe(b.html);
  });

  it("renders the real nmap report layout from the ports array", () => {
    const { html } = buildSkinHtml(SAMPLES[2]);
    expect(html).toContain("Starting Nmap");
    expect(html).toContain("Nmap scan report for");
    expect(html).toContain("192.168.1.5");
    expect(html).toContain("PORT");
    expect(html).toContain("OpenSSH 8.9p1");
    expect(html).toContain("Nmap done:");
  });

  it("escapes injected markup in tool-native data (no raw script tags)", () => {
    const evil: ScreenshotSpec = {
      tool: "terminal",
      variant: "kali",
      command: "<script>alert(1)</script>",
      stdout: "<img src=x onerror=alert(2)>"
    };
    const { html } = buildSkinHtml(evil);
    expect(html).not.toContain("<script>alert(1)</script>");
    expect(html).not.toContain("<img src=x onerror");
    expect(html).toContain("&lt;script&gt;");
  });
});

describe("parseScreenshotSpec", () => {
  it("round-trips each valid tool-native shape", () => {
    for (const spec of SAMPLES) {
      const parsed = parseScreenshotSpec(spec as unknown);
      expect(parsed).not.toBeNull();
      expect(parsed?.tool).toBe(spec.tool);
    }
  });

  it("rejects malformed specs by returning null (never throws)", () => {
    expect(parseScreenshotSpec(null)).toBeNull();
    expect(parseScreenshotSpec({ tool: "nmap" })).toBeNull(); // no target/ports
    expect(parseScreenshotSpec({ tool: "nmap", target: "x", ports: [] })).toBeNull(); // empty ports
    expect(parseScreenshotSpec({ tool: "jadx", className: "X" })).toBeNull(); // no java
    expect(parseScreenshotSpec({ tool: "unknown", foo: 1 })).toBeNull();
    expect(parseScreenshotSpec({ tool: "wireshark", packets: "nope" })).toBeNull();
  });

  it("coerces loose-but-recoverable nmap port fields", () => {
    const parsed = parseScreenshotSpec({
      tool: "nmap",
      target: "10.0.0.1",
      ports: [{ port: "443", state: "open", service: "https" }]
    });
    expect(parsed?.tool).toBe("nmap");
    if (parsed?.tool === "nmap") {
      expect(parsed.ports[0].port).toBe(443);
      expect(parsed.ports[0].version).toBe("");
    }
  });
});

describe("resolveStepScreenshotSpec", () => {
  const baseStep = (over: Partial<TerminalStep>): TerminalStep => ({
    command: "nmap -sV 10.0.0.1",
    observation: "PORT   STATE SERVICE",
    screenshotHint: null,
    ...over
  });

  it("returns null for a step with no screenshotHint (no slot)", () => {
    expect(resolveStepScreenshotSpec(baseStep({}), "kali")).toBeNull();
  });

  it("derives a terminal fallback when the step has a hint but no structured spec", () => {
    const spec = resolveStepScreenshotSpec(baseStep({ screenshotHint: "scan" }), "linux");
    expect(spec).not.toBeNull();
    expect(spec?.tool).toBe("terminal");
    if (spec?.tool === "terminal") {
      expect(spec.variant).toBe("linux");
      expect(spec.command).toBe("nmap -sV 10.0.0.1");
    }
  });

  it("prefers the structured spec when present", () => {
    const structured: ScreenshotSpec = SAMPLES[2];
    const spec = resolveStepScreenshotSpec(
      baseStep({ screenshotHint: "nmap scan", screenshot: structured }),
      "kali"
    );
    expect(spec?.tool).toBe("nmap");
  });

  it("deriveTerminalSpec maps environment to the prompt variant", () => {
    expect(deriveTerminalSpec(baseStep({}), "kali").tool).toBe("terminal");
    const linux = deriveTerminalSpec(baseStep({}), "linux");
    if (linux.tool === "terminal") expect(linux.variant).toBe("linux");
  });
});
