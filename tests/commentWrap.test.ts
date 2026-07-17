import { describe, expect, it } from "vitest";
import { continuationPrefixFor, wrapCodeRow } from "@/lib/labManualPdf";

describe("continuationPrefixFor", () => {
  it("repeats // on continuations of a line comment", () => {
    expect(continuationPrefixFor("    ", "    // a comment")).toBe("    // ");
  });

  it("repeats # on continuations of a Python/shell comment", () => {
    expect(continuationPrefixFor("  ", "  # a comment")).toBe("  # ");
  });

  it("repeats -- on continuations of a SQL comment", () => {
    expect(continuationPrefixFor("", "-- a comment")).toBe("-- ");
  });

  it("aligns under /* without repeating the marker", () => {
    expect(continuationPrefixFor("  ", "  /* a block comment")).toBe("     "); // 2 + 3
  });

  it("aligns under * without repeating the marker (javadoc continuation lines)", () => {
    expect(continuationPrefixFor("    ", "    * a javadoc line")).toBe("      "); // 4 + 2
  });

  it("regular code gets the plain generic hang", () => {
    expect(continuationPrefixFor("  ", "  int x = 1;")).toBe("    "); // 2 + 2
  });
});

describe("wrapCodeRow — comments wrap cleanly", () => {
  it("a long single-line // comment: every continuation still starts with //", () => {
    const row =
      "    // This is an extremely long single line comment explaining the purpose of this method in great detail";
    const lines = wrapCodeRow(row, 40);
    expect(lines.length).toBeGreaterThan(1);
    for (const l of lines.slice(1)) {
      expect(l.trimStart().startsWith("//")).toBe(true);
    }
  });

  it("a long # comment: every continuation still starts with #", () => {
    const row = "    # This is a very long python comment that definitely needs to wrap across more than one line";
    const lines = wrapCodeRow(row, 35);
    expect(lines.length).toBeGreaterThan(1);
    for (const l of lines.slice(1)) {
      expect(l.trimStart().startsWith("#")).toBe(true);
    }
  });

  it("a long javadoc * line: continuations do NOT repeat the *  (would look like a new bullet)", () => {
    const row = "    * This is a very long javadoc description that will need to wrap across more than one output line";
    const lines = wrapCodeRow(row, 40);
    expect(lines.length).toBeGreaterThan(1);
    for (const l of lines.slice(1)) {
      expect(l.trimStart().startsWith("*")).toBe(false);
    }
  });

  it("preserves the original indentation on every continuation", () => {
    const row = "        // deeply indented comment that is long enough to wrap onto a second visual line here";
    const lines = wrapCodeRow(row, 40);
    expect(lines.length).toBeGreaterThan(1);
    for (const l of lines) {
      expect(l.startsWith("        ")).toBe(true);
    }
  });

  it("never overflows the given width budget", () => {
    const row = "    // " + "word ".repeat(40);
    const lines = wrapCodeRow(row, 50);
    for (const l of lines) {
      expect(l.length).toBeLessThanOrEqual(50);
    }
  });

  it("short lines are returned unchanged (no unnecessary wrapping)", () => {
    expect(wrapCodeRow("// short", 80)).toEqual(["// short"]);
  });

  it("regular (non-comment) long lines still wrap with the original generic hang", () => {
    const row = "    someVeryLongVariableName = anotherVeryLongFunctionCallHere(argumentOne, argumentTwo, argumentThree);";
    const lines = wrapCodeRow(row, 40);
    expect(lines.length).toBeGreaterThan(1);
    // Continuation is NOT comment-prefixed since this isn't a comment line.
    for (const l of lines.slice(1)) {
      expect(l.trimStart().startsWith("//")).toBe(false);
      expect(l.trimStart().startsWith("#")).toBe(false);
    }
  });

  it("does not modify the underlying content — same words survive, just re-split", () => {
    const row = "    // one two three four five six seven eight nine ten eleven twelve thirteen";
    const lines = wrapCodeRow(row, 30);
    const rejoined = lines.map((l) => l.replace(/^[ \t]*(?:\/\/ ?)?/, "")).join(" ").replace(/\s+/g, " ").trim();
    for (const word of ["one", "five", "ten", "thirteen"]) {
      expect(rejoined).toContain(word);
    }
  });
});
