import { describe, expect, it } from "vitest";
import { jsPDF } from "jspdf";
import { buildSinglePracticalPdf } from "@/lib/labManualPdf";
import { stripFigures } from "@/lib/screenshots";
import { normalizeCwd, stepPromptLines, windowsPrompt } from "@/lib/terminalPrompt";
import type { PracticalResult } from "@/lib/ai-types";

const PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

function pageText(doc: jsPDF, pageNumber: number): string {
  const raw = (doc.internal.pages as unknown as string[][])[pageNumber].join("\n");
  const re = /\(((?:[^()\\]|\\.)*)\)\s*Tj/g;
  const out: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw))) out.push(m[1]);
  return out.join(" ");
}

describe("normalizeCwd", () => {
  it("strips a single trailing separator", () => {
    expect(normalizeCwd("C:/Projects/Python/")).toBe("C:/Projects/Python");
    expect(normalizeCwd("C:/Projects/Python")).toBe("C:/Projects/Python");
  });

  it("trims surrounding whitespace", () => {
    expect(normalizeCwd("  /home/user  ")).toBe("/home/user");
  });

  it("returns null for empty / whitespace / nullish input", () => {
    expect(normalizeCwd("")).toBeNull();
    expect(normalizeCwd("   ")).toBeNull();
    expect(normalizeCwd(undefined)).toBeNull();
    expect(normalizeCwd(null)).toBeNull();
  });

  it("does not collapse a root path to an empty string", () => {
    expect(normalizeCwd("/")).toBe("/");
  });
});

describe("prompt builders embed the working directory", () => {
  it("windowsPrompt falls back to the default desktop path", () => {
    expect(windowsPrompt()).toBe("PS C:\\Users\\Student\\Desktop>");
  });

  it("windowsPrompt uses a custom path when given one", () => {
    expect(windowsPrompt("C:/Work")).toBe("PS C:/Work>");
  });

  it("linux and kali prompts carry the cwd", () => {
    expect(stepPromptLines("ls", "linux", false, "/srv/app")[0]).toContain("/srv/app");
    expect(stepPromptLines("ls", "kali", false, "/srv/app")[0]).toContain("/srv/app");
  });

  it("defaults to ~ when no cwd is given", () => {
    expect(stepPromptLines("ls", "linux")[0]).toBe("user@host:~$ ls");
  });
});

const result: PracticalResult = {
  aim: "Add two numbers.",
  code: "a = 1\nb = 2\nprint(a + b)",
  expectedOutput: "3",
  figures: [
    {
      section: "code",
      caption: "FIGURE_CAPTION_SENTINEL",
      spec: { tool: "console", title: "Output", command: "python p.py", stdout: "3" }
    }
  ]
};

describe("Include Code & Output Screenshots toggle", () => {
  it("ON with a rendered asset: the figure and caption are drawn", () => {
    const doc = buildSinglePracticalPdf(
      "Programming",
      1,
      result,
      "Python",
      undefined,
      undefined,
      "ide",
      { "1:f0": { dataUrl: PNG, width: 1, height: 1, format: "PNG" } }
    );
    expect(pageText(doc, 1)).toContain("FIGURE_CAPTION_SENTINEL");
  });

  it("ON before rendering completes: no placeholder or empty slot is exported", () => {
    const text = pageText(buildSinglePracticalPdf("Programming", 1, result, "Python"), 1);
    expect(text).not.toContain("FIGURE_CAPTION_SENTINEL");
    expect(text).not.toContain("Insert screenshot");
  });

  it("OFF: no figure and no placeholder, while Code and Output survive untouched", () => {
    const doc = buildSinglePracticalPdf("Programming", 1, stripFigures(result), "Python");
    const text = pageText(doc, 1);
    expect(text).not.toContain("FIGURE_CAPTION_SENTINEL");
    expect(text).not.toContain("Insert screenshot");
    // The rest of the document is unchanged.
    expect(text).toContain("Add two numbers.");
    expect(text).toContain("print");
    expect(text).toContain("3");
  });

  it("also clears per-step screenshot hints so terminal steps lose their slots", () => {
    const withSteps: PracticalResult = {
      aim: "Scan a host.",
      steps: [
        {
          command: "nmap -sV target",
          observation: "22/tcp open ssh",
          screenshotHint: "STEP_HINT_SENTINEL",
          screenshot: null
        }
      ]
    };
    const doc = buildSinglePracticalPdf(
      "Security",
      1,
      stripFigures(withSteps),
      "Other",
      undefined,
      undefined,
      "kali"
    );
    const text = pageText(doc, 1);
    expect(text).not.toContain("STEP_HINT_SENTINEL");
    // The step transcript itself is untouched.
    expect(text).toContain("nmap -sV target");
  });

  it("does not mutate the caller's result", () => {
    const original = JSON.parse(JSON.stringify(result));
    stripFigures(result);
    expect(result).toEqual(original);
  });
});
