import { describe, expect, it } from "vitest";
import { normalizeCodeBlock } from "@/lib/codeFormat";

describe("normalizeCodeBlock — leaves good code alone", () => {
  it("returns already-formatted code byte-identical", () => {
    const code = [
      "public class Main {",
      "    public static void main(String[] args) {",
      "        // keep this comment",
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

  it("never reflows Python (indentation is significant and unrecoverable)", () => {
    const collapsed = "def f(): x = 1; y = 2; return x + y; # a long single line of python code here";
    expect(normalizeCodeBlock(collapsed, "Python")).toBe(collapsed);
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

  // Where a // comment ended is unrecoverable once newlines are gone. The
  // contract is only that the comment text survives and the surrounding
  // block structure is still rebuilt — not that statements trailing the
  // comment are separated from it, which is not knowable.
  it("preserves line comment text and still rebuilds surrounding structure", () => {
    const src =
      "public class T { void f() { // set up the counter" +
      " int counter = 0; counter++; } void g() { int other = 99; } }";
    const r = normalizeCodeBlock(src, "Java");
    expect(r).toContain("// set up the counter");
    expect(r).toContain("void g() {");
    expect(r).toContain("int other = 99;");
    expect(r.split("\n").length).toBeGreaterThan(5);
  });

  it("preserves block comments as their own line", () => {
    const src =
      "public class T { /* build the totals table */ void f() { int a = 1; a++; }" +
      " void g() { int b = 2; } }";
    const r = normalizeCodeBlock(src, "Java");
    expect(r).toContain("/* build the totals table */");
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
