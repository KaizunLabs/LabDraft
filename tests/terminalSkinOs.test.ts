import { describe, expect, it } from "vitest";
import { renderTerminalSkin } from "@/lib/screenshots/skins/terminal";
import { buildSkinHtml } from "@/lib/screenshots/skins";
import { buildSinglePracticalPdf } from "@/lib/labManualPdf";
import {
  deriveTerminalSpec,
  resolveStepScreenshotSpec,
  withTerminalOs
} from "@/lib/screenshots/spec";
import { DEFAULT_TERMINAL_OS, ENVIRONMENT_LABELS, type ScreenshotSpec, type TerminalStep } from "@/lib/ai-types";

/**
 * The terminal figure can imitate either desktop. These pin the two things
 * that are easy to break silently: that each variant actually renders its own
 * chrome, and that the user's choice survives the whole path from the form
 * down to the HTML the capture is rasterized from.
 */

const step = (over: Partial<TerminalStep> = {}): TerminalStep => ({
  command: "python practical4.py",
  observation: "Sorted: [1, 3, 7, 9]",
  screenshotHint: "program output",
  screenshot: null,
  ...over
});

describe("terminal skin: macOS vs Windows chrome", () => {
  it("draws traffic lights and rounded corners for mac", () => {
    const { html } = renderTerminalSkin({
      variant: "linux",
      command: "ls -la",
      stdout: "total 0",
      os: "mac"
    });
    // The three macOS dots, by their actual colours.
    expect(html).toContain("#ff5f57");
    expect(html).toContain("#febc2e");
    expect(html).toContain("#28c840");
    expect(html).toContain("border-radius:10px");
    expect(html).toContain("user@host");
  });

  it("draws squared chrome with caption buttons and a PowerShell prompt for windows", () => {
    const { html } = renderTerminalSkin({
      variant: "linux",
      command: "python practical4.py",
      stdout: "Sorted: [1, 3, 7, 9]",
      os: "windows"
    });
    // No traffic lights, no rounded corner.
    expect(html).not.toContain("#ff5f57");
    expect(html).not.toContain("border-radius:10px");
    // Windows Terminal's own background, PowerShell prompt and title.
    expect(html).toContain("#0c0c0c");
    expect(html).toContain("PS ");
    expect(html).toContain("C:\\Users\\Student");
    expect(html).toContain("Windows PowerShell");
    // The linux prompt must not leak through.
    expect(html).not.toContain("user@host");
  });

  it("defaults to the historical mac chrome when os is absent", () => {
    const { html } = renderTerminalSkin({
      variant: "kali",
      command: "nmap -sV target",
      stdout: "open 22/tcp"
    });
    expect(html).toContain("#ff5f57");
    expect(html).toContain("border-radius:10px");
  });

  it("escapes model text in the windows variant too", () => {
    const { html } = renderTerminalSkin({
      variant: "linux",
      command: "<img src=x onerror=alert(1)>",
      stdout: "</div><script>alert(2)</script>",
      os: "windows"
    });
    expect(html).not.toContain("<img src=x");
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;img");
  });
});

describe("the choice flows from the form to the rendered HTML", () => {
  it.each(["kali", "linux", "bash", "powershell", "cmd"] as const)("keeps the %s PDF title independent of Windows chrome", (environment) => {
    const pdf = buildSinglePracticalPdf(
      "Local shell lab", 1,
      {
        aim: "Inspect the workspace",
        steps: [{ command: "echo sample", observation: "sample", screenshotHint: "Terminal output" }]
      },
      "Bash / Shell", undefined, undefined, environment, undefined, "windows"
    ).output();
    expect(pdf).toContain(ENVIRONMENT_LABELS[environment]);
    expect(pdf).not.toContain("Windows PowerShell");
  });

  it("resolveStepScreenshotSpec carries os onto the derived spec", () => {
    const spec = resolveStepScreenshotSpec(step(), "linux", "windows");
    expect(spec).not.toBeNull();
    expect(spec).toMatchObject({ tool: "terminal", os: "windows" });
  });

  it("the user's choice overrides an os the model emitted", () => {
    // The dropdown is a statement about the student's own machine; the model
    // has no way to know that, so it must not win.
    const modelSpec = resolveStepScreenshotSpec(
      step({ screenshot: { tool: "terminal", variant: "kali", command: "ls", stdout: "", os: "mac" } }),
      "kali",
      "windows"
    );
    expect(modelSpec).toMatchObject({ os: "windows" });
  });

  it("leaves non-terminal specs untouched", () => {
    // A Windows-framed nmap window would assert something nobody chose.
    const nmap: ScreenshotSpec = {
      tool: "nmap",
      target: "10.0.0.1",
      startedAt: "",
      elapsed: "",
      ports: []
    };
    expect(withTerminalOs(nmap, "windows")).toBe(nmap);
  });

  it("applies the explicit desktop choice to VS Code figures", () => {
    const vscode: ScreenshotSpec = {
      tool: "vscode",
      filename: "Main.java",
      language: "Java",
      code: "public class Main {}",
      terminalOutput: "",
      os: "mac"
    };
    expect(withTerminalOs(vscode, "windows")).toMatchObject({
      tool: "vscode",
      os: "windows"
    });
  });

  it("reaches buildSkinHtml, so the captured PNG differs per choice", () => {
    const win = buildSkinHtml(deriveTerminalSpec(step(), "linux", "windows"));
    const mac = buildSkinHtml(deriveTerminalSpec(step(), "linux", "mac"));
    expect(win?.html).toContain("user@host");
    expect(win?.html).not.toContain("Windows PowerShell");
    expect(mac?.html).toContain("#ff5f57");
    expect(win?.html).not.toBe(mac?.html);
  });

  it("defaults to mac", () => {
    expect(DEFAULT_TERMINAL_OS).toBe("mac");
  });

  it("also reaches the PDF terminal chrome and prompt", () => {
    const result = {
      aim: "Run a Java program.",
      code: "public class Main { public static void main(String[] args) {} }",
      expectedOutput: "done"
    };
    const windows = buildSinglePracticalPdf(
      "Java",
      1,
      result,
      "Java",
      undefined,
      undefined,
      "ide",
      undefined,
      "windows"
    ).output();
    const mac = buildSinglePracticalPdf("Java", 1, result, "Java").output();

    expect(windows).toContain("Windows PowerShell");
    expect(windows).toContain("PS C:\\\\Users\\\\Student\\\\Desktop>");
    expect(windows).not.toContain("user@host");
    expect(mac).toContain("Terminal");
    expect(mac).toContain("user@host:~$");
    expect(mac).not.toContain("Windows PowerShell");
  });
});
