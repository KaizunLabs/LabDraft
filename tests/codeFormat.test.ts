import { describe, expect, it } from "vitest";
import { normalizeCodeBlock, stripComments } from "@/lib/codeFormat";

describe("normalizeCodeBlock — leaves good code alone", () => {
  it("returns already-formatted, comment-free code byte-identical", () => {
    const code = [
      "public class Main {",
      "    public static void main(String[] args) {",
      "        System.out.println(\"Hello\");",
      "",
      "        int x = 1;",
      "    }",
      "}"
    ].join("\n");
    expect(normalizeCodeBlock(code, "Java")).toBe(code);
  });

  it("preserves blank lines, tabs and deep indentation exactly", () => {
    const code = "class A {\n\tvoid f() {\n\t\t\tint deep = 1;\n\n\t}\n}";
    expect(normalizeCodeBlock(code, "Java")).toBe(code);
  });

  it("never reflows Python (indentation is significant and unrecoverable), and strips its trailing comment", () => {
    const collapsed = "def f(): x = 1; y = 2; return x + y; # a long single line of python code here";
    expect(normalizeCodeBlock(collapsed, "Python")).toBe("def f(): x = 1; y = 2; return x + y;");
  });

  it("leaves short one-liners alone", () => {
    expect(normalizeCodeBlock("int x = 1;", "Java")).toBe("int x = 1;");
  });

  it("normalizes CRLF to LF without otherwise touching content", () => {
    expect(normalizeCodeBlock("a();\r\nb();", "Java")).toBe("a();\nb();");
  });
});

describe("normalizeCodeBlock — repairs collapsed C-family code", () => {
  const collapsedJava =
    'public class KruskalMST { private static class Edge { int src, dest, weight; ' +
    'Edge(int src, int dest, int weight) { this.src = src; this.dest = dest; this.weight = weight; } } ' +
    'public static void main(String[] args) { int total = 0; ' +
    'for (int i = 0; i < 10; i++) { total += i; } System.out.println("MST weight: " + total); } }';

  const out = normalizeCodeBlock(collapsedJava, "Java");

  it("produces real line breaks", () => {
    expect(out.split("\n").length).toBeGreaterThan(10);
  });

  it("indents nested blocks", () => {
    expect(out).toContain("\n    private static class Edge {");
    expect(out).toContain("\n        int src, dest, weight;");
  });

  it("does not break inside a for(;;) header", () => {
    expect(out).toContain("for (int i = 0; i < 10; i++) {");
  });

  it("does not break inside string literals", () => {
    expect(out).toContain('System.out.println("MST weight: " + total);');
  });

  it("closes braces at the right depth", () => {
    const lines = out.split("\n");
    expect(lines[lines.length - 1]).toBe("}");
    expect(out.split("{").length).toBe(out.split("}").length);
  });

  it("keeps `} else {` joined", () => {
    const src =
      "public class T { void f(int a) { if (a > 0) { one(); } else { two(); } } " +
      "void g() { int filler = 12345; } }";
    const r = normalizeCodeBlock(src, "Java");
    expect(r).toContain("} else {");
  });

  // Where a // comment ended is unrecoverable once newlines are gone, but the
  // comment itself must not survive either way — the contract is that it's
  // stripped and the surrounding block structure is still rebuilt correctly.
  it("strips a line comment and still rebuilds surrounding structure", () => {
    const src =
      "public class T { void f() { // set up the counter" +
      " int counter = 0; counter++; } void g() { int other = 99; } }";
    const r = normalizeCodeBlock(src, "Java");
    expect(r).not.toContain("set up the counter");
    expect(r).toContain("void g() {");
    expect(r).toContain("int other = 99;");
    expect(r.split("\n").length).toBeGreaterThan(5);
  });

  it("strips block comments and keeps the surrounding code", () => {
    const src =
      "public class T { /* build the totals table */ void f() { int a = 1; a++; }" +
      " void g() { int b = 2; } }";
    const r = normalizeCodeBlock(src, "Java");
    expect(r).not.toContain("build the totals table");
    expect(r).toContain("int a = 1;");
  });

  it("handles C and C++ too", () => {
    const c = 'int main(void) { int i = 0; for (i = 0; i < 5; i++) { printf("%d", i); } return 0; }';
    expect(normalizeCodeBlock(c, "C").split("\n").length).toBeGreaterThan(4);
    expect(normalizeCodeBlock(c, "C++").split("\n").length).toBeGreaterThan(4);
  });
});

describe("normalizeCodeBlock — robustness", () => {
  // normalizeCodeBlock runs inside the route's JSON parser, and generateParsed
  // treats a throw from that parser as malformed model output — so any crash
  // here would surface to users as a spurious 502, not as bad formatting.
  it("never throws on adversarial input", () => {
    const nasty = [
      "", "{", "}", "}}}}}}}", "{{{{{{{",
      '"unterminated string', "'unterminated char",
      "/* unterminated block comment", "// unterminated line comment",
      "\\", '"\\', "a".repeat(50_000), "{".repeat(5_000), ";".repeat(5_000),
      'public class A { String s = "}"; }',
      "public class A { char c = '{'; }",
      'public class A { String s = "\\" }"; int x = 1; }',
      "for(;;){}", " ", "😀 {} ; {}", 'x = "a\\nb"; y = 1;'
    ];
    for (const n of nasty) {
      for (const lang of ["Java", "C", "C++", "Python", "SQL", "Other"]) {
        expect(() => normalizeCodeBlock(n, lang), `${lang}: ${n.slice(0, 24)}`).not.toThrow();
      }
    }
  });

  it("survives pathological nesting without exploding the indent", () => {
    const start = Date.now();
    expect(() => normalizeCodeBlock("{ ".repeat(20_000), "Java")).not.toThrow();
    expect(() => normalizeCodeBlock("x;".repeat(20_000), "Java")).not.toThrow();
    expect(Date.now() - start).toBeLessThan(3_000);
  });
});

describe("normalizeCodeBlock — markdown fences", () => {
  it("strips a fence wrapping the whole value", () => {
    expect(normalizeCodeBlock('```java\npublic class A {}\n```', "Java")).toBe("public class A {}");
  });

  it("strips a bare fence with no language tag", () => {
    expect(normalizeCodeBlock("```\nint x = 1;\n```", "Java")).toBe("int x = 1;");
  });

  it("leaves backticks that are part of real content", () => {
    const code = 'String s = "```";\nint x = 1;';
    expect(normalizeCodeBlock(code, "Java")).toBe(code);
  });
});

describe("stripComments — the no-comments generation rule's backstop", () => {
  it("strips // line comments in C-family/JS-like code", () => {
    const code = 'int x = 1; // set x\nint y = 2;';
    expect(stripComments(code, "Java")).toBe("int x = 1;\nint y = 2;");
  });

  it("strips /* */ block comments everywhere", () => {
    const code = "/* header */\nint x = 1;\nint y = 2; /* inline */ int z = 3;";
    expect(stripComments(code, "C")).toBe("int x = 1;\nint y = 2;  int z = 3;");
  });

  it("strips HTML comments", () => {
    const code = "<!-- top of page -->\n<h1>Hi</h1>";
    expect(stripComments(code, "HTML/CSS")).toBe("<h1>Hi</h1>");
  });

  it("strips Python # comments but leaves a shebang alone", () => {
    const code = "#!/usr/bin/env python\nx = 1  # the value\nprint(x)";
    expect(stripComments(code, "Python")).toBe("#!/usr/bin/env python\nx = 1\nprint(x)");
  });

  it("strips a Python module docstring and a function docstring", () => {
    const code = [
      '"""Module docstring."""',
      "def add(a, b):",
      '    """Add two numbers."""',
      "    return a + b"
    ].join("\n");
    expect(stripComments(code, "Python")).toBe("def add(a, b):\n    return a + b");
  });

  it("does not strip a # inside a Python string", () => {
    const code = 'print("Room #101")';
    expect(stripComments(code, "Python")).toBe(code);
  });

  it("never strips # as a C-preprocessor directive", () => {
    const code = "#include <stdio.h>\n#define MAX 100\nint main() { return 0; }";
    expect(stripComments(code, "C")).toBe(code);
  });

  it("strips SQL -- comments but leaves other languages' -- (e.g. decrement) alone", () => {
    expect(stripComments("SELECT * FROM t; -- get everything", "SQL")).toBe("SELECT * FROM t;");
    expect(stripComments("int i = 10;\ni--;\n// not sql", "Java")).toBe("int i = 10;\ni--;");
  });

  it("leaves comment-shaped substrings inside string literals alone", () => {
    const code = 'String url = "https://example.com"; String tag = "<!-- not a comment -->";';
    expect(stripComments(code, "Java")).toBe(code);
  });

  it("is idempotent — running it again on already-clean code changes nothing", () => {
    const code = "int x = 1;\nint y = 2;";
    expect(stripComments(stripComments(code, "Java"), "Java")).toBe(code);
  });

  it("never throws on adversarial or empty input", () => {
    const nasty = ["", "/* unterminated", "// unterminated", "<!-- unterminated", '"unterminated string # not a comment'];
    for (const n of nasty) {
      for (const lang of ["Java", "C", "Python", "SQL", "HTML/CSS", "Other"]) {
        expect(() => stripComments(n, lang)).not.toThrow();
      }
    }
  });
});
