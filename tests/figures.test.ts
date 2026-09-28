import { describe, expect, it } from "vitest";
import { parseFigures, parseScreenshotSpec, sanitizeDiagramSvg } from "@/lib/screenshots/spec";
import { buildSkinHtml } from "@/lib/screenshots/skins";
import { figureSlotKey, screenshotSlotKey } from "@/lib/screenshots";

describe("sanitizeDiagramSvg", () => {
  const OK = '<svg viewBox="0 0 100 60"><rect x="1" y="1" width="20" height="10"/><text x="5" y="30">A</text></svg>';

  it("accepts a plain drawing-only svg unchanged in substance", () => {
    const out = sanitizeDiagramSvg(OK);
    expect(out).toContain("<rect");
    expect(out).toContain("<text");
  });

  it("rejects anything that is not a single <svg> root", () => {
    expect(sanitizeDiagramSvg("<div>nope</div>")).toBeNull();
    expect(sanitizeDiagramSvg("not svg at all")).toBeNull();
    expect(sanitizeDiagramSvg("")).toBeNull();
    expect(sanitizeDiagramSvg(null)).toBeNull();
    // Trailing markup after the closing tag would escape the wrapper.
    expect(sanitizeDiagramSvg(`${OK}<script>alert(1)</script>`)).toBeNull();
  });

  it("strips <script> rather than passing it through", () => {
    const out = sanitizeDiagramSvg(
      '<svg viewBox="0 0 10 10"><script>alert(1)</script><rect width="5" height="5"/></svg>'
    );
    expect(out).not.toBeNull();
    expect(out).not.toMatch(/script/i);
    expect(out).toContain("<rect");
  });

  it("strips inline event handlers in every quoting style", () => {
    for (const attr of ['onload="alert(1)"', "onclick='alert(1)'", "onmouseover=alert(1)"]) {
      const out = sanitizeDiagramSvg(`<svg viewBox="0 0 10 10"><rect ${attr} width="5" height="5"/></svg>`);
      expect(out, attr).not.toBeNull();
      expect(out, attr).not.toMatch(/\bon[a-z]+\s*=/i);
    }
  });

  it("removes elements that can load remote or foreign content", () => {
    const out = sanitizeDiagramSvg(
      '<svg viewBox="0 0 10 10"><image href="http://evil/x.png"/><foreignObject><body>hi</body></foreignObject><circle r="3"/></svg>'
    );
    expect(out).not.toBeNull();
    expect(out).not.toMatch(/<image|<foreignObject/i);
    expect(out).toContain("<circle");
  });

  it("refuses javascript: payloads hidden in comments or CDATA", () => {
    expect(
      sanitizeDiagramSvg('<svg viewBox="0 0 10 10"><!-- <script>alert(1)</script> --><rect width="5"/></svg>')
    ).toContain("<rect");
    const cdata = sanitizeDiagramSvg(
      '<svg viewBox="0 0 10 10"><![CDATA[<script>alert(1)</script>]]><rect width="5"/></svg>'
    );
    expect(cdata).not.toMatch(/script/i);
  });

  it("drops an svg left with no drawing primitives", () => {
    expect(sanitizeDiagramSvg('<svg viewBox="0 0 10 10"><script>x()</script></svg>')).toBeNull();
  });
});

describe("parseScreenshotSpec — non-terminal kinds", () => {
  it("accepts a vscode spec and defaults the optional fields", () => {
    const spec = parseScreenshotSpec({ tool: "vscode", code: "print(1)" });
    expect(spec).toEqual({
      tool: "vscode",
      filename: "main.txt",
      language: "",
      code: "print(1)",
      terminalOutput: ""
    });
  });

  it("rejects a vscode spec with no code", () => {
    expect(parseScreenshotSpec({ tool: "vscode", code: "   " })).toBeNull();
    expect(parseScreenshotSpec({ tool: "vscode" })).toBeNull();
  });

  it("normalizes ragged table rows to the header width", () => {
    const spec = parseScreenshotSpec({
      tool: "table",
      title: "Readings",
      columns: ["S.No", "Voltage", "Current"],
      rows: [["1", "2.0"], ["2", "4.0", "0.8", "extra"], [3, 6, 1.2]]
    });
    expect(spec).toEqual({
      tool: "table",
      title: "Readings",
      columns: ["S.No", "Voltage", "Current"],
      rows: [
        ["1", "2.0", ""],
        ["2", "4.0", "0.8"],
        ["3", "6", "1.2"]
      ]
    });
  });

  it("rejects a table with no columns or no rows", () => {
    expect(parseScreenshotSpec({ tool: "table", columns: [], rows: [["a"]] })).toBeNull();
    expect(parseScreenshotSpec({ tool: "table", columns: ["a"], rows: [] })).toBeNull();
  });

  it("rejects a diagram whose svg does not survive sanitization", () => {
    expect(parseScreenshotSpec({ tool: "diagram", title: "x", svg: "<div>no</div>" })).toBeNull();
  });

  it("rejects an unknown tool", () => {
    expect(parseScreenshotSpec({ tool: "photoshop", code: "x" })).toBeNull();
  });
});

describe("parseFigures", () => {
  const goodSpec = { tool: "console", title: "Run", command: "python main.py", stdout: "42" };

  it("keeps well-formed figures and drops malformed ones individually", () => {
    const figures = parseFigures([
      { section: "output", caption: "Program output", spec: goodSpec },
      { section: "output", caption: "no spec" },
      { section: "not-a-section", caption: "bad anchor", spec: goodSpec },
      { section: "theory", caption: "", spec: goodSpec }
    ]);
    expect(figures).toHaveLength(1);
    expect(figures[0].section).toBe("output");
    expect(figures[0].caption).toBe("Program output");
  });

  it("caps the number of figures", () => {
    const many = Array.from({ length: 10 }, (_, i) => ({
      section: "output",
      caption: `Figure ${i}`,
      spec: goodSpec
    }));
    expect(parseFigures(many).length).toBeLessThanOrEqual(4);
  });

  it("normalizes a model-supplied Figure prefix exactly once", () => {
    const [figure] = parseFigures([
      { section: "output", caption: "Figure: Figure: Program output", spec: goodSpec }
    ]);
    expect(figure.caption).toBe("Program output");
  });

  it("returns an empty array for absent or non-array input", () => {
    expect(parseFigures(undefined)).toEqual([]);
    expect(parseFigures("nope")).toEqual([]);
  });
});

describe("slot keys", () => {
  it("never collides between a step slot and a figure slot", () => {
    expect(figureSlotKey(1, 0)).not.toBe(screenshotSlotKey(1, 0));
    const keys = new Set([
      screenshotSlotKey(2, 1),
      figureSlotKey(2, 1),
      screenshotSlotKey(21, 1),
      figureSlotKey(21, 1)
    ]);
    expect(keys.size).toBe(4);
  });
});

describe("buildSkinHtml — new kinds render", () => {
  it("renders a vscode window with the code and filename", () => {
    const { html } = buildSkinHtml({
      tool: "vscode",
      filename: "sort.py",
      language: "Python",
      code: "def main():\n    print('hi')",
      terminalOutput: "hi"
    });
    expect(html).toContain("sort.py");
    expect(html).toContain("Visual Studio Code");
    expect(html).toContain("Python");
  });

  it("escapes untrusted text in table cells", () => {
    const { html } = buildSkinHtml({
      tool: "table",
      title: "T",
      columns: ["<b>col</b>"],
      rows: [["<img src=x onerror=alert(1)>"]]
    });
    expect(html).not.toContain("<img");
    expect(html).not.toContain("<b>col</b>");
    expect(html).toContain("&lt;img");
  });

  it("embeds an already-sanitized diagram verbatim", () => {
    const svg = sanitizeDiagramSvg('<svg viewBox="0 0 10 10"><circle r="4"/></svg>')!;
    const { html } = buildSkinHtml({ tool: "diagram", title: "Setup", svg });
    expect(html).toContain("<circle");
    expect(html).toContain("Setup");
  });
});
