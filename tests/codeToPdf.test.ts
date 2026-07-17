import { describe, expect, it } from "vitest";
import { normalizeCodeBlock } from "@/lib/codeFormat";
import { buildSinglePracticalPdf } from "@/lib/labManualPdf";

/** A real single-line blob of the shape the model returned for Kruskal. */
const REAL_COLLAPSED_KRUSKAL =
  'public class KruskalMST { private static class Edge implements Comparable<Edge> { int src, dest, weight; ' +
  'Edge(int src, int dest, int weight) { this.src = src; this.dest = dest; this.weight = weight; } ' +
  'public int compareTo(Edge other) { return this.weight - other.weight; } } ' +
  'private static int[] parent; private static int find(int i) { if (parent[i] != i) { parent[i] = find(parent[i]); } return parent[i]; } ' +
  'private static void union(int x, int y) { int rootX = find(x); int rootY = find(y); if (rootX != rootY) { parent[rootY] = rootX; } } ' +
  'public static void main(String[] args) { int vertices = 4; java.util.List<Edge> edges = new java.util.ArrayList<>(); ' +
  'edges.add(new Edge(0, 1, 10)); edges.add(new Edge(0, 2, 6)); edges.add(new Edge(0, 3, 5)); ' +
  'edges.add(new Edge(1, 3, 15)); edges.add(new Edge(2, 3, 4)); java.util.Collections.sort(edges); ' +
  'parent = new int[vertices]; for (int i = 0; i < vertices; i++) { parent[i] = i; } int totalWeight = 0; ' +
  'for (Edge e : edges) { if (find(e.src) != find(e.dest)) { union(e.src, e.dest); totalWeight += e.weight; ' +
  'System.out.println("Edge " + e.src + " - " + e.dest + " weight " + e.weight); } } ' +
  'System.out.println("Minimum Spanning Tree weight: " + totalWeight); } }';

const ESCAPED_PDF_CHAR = /\\([()\\])/g;

function pdfText(doc: ReturnType<typeof buildSinglePracticalPdf>): string {
  const raw = doc.output("arraybuffer");
  // jsPDF escapes ( ) \ inside PDF string literals — unescape so assertions
  // can be written in plain source form.
  return Buffer.from(raw).toString("latin1").replace(ESCAPED_PDF_CHAR, "$1");
}

describe("collapsed Java code to PDF", () => {
  const fixed = normalizeCodeBlock(REAL_COLLAPSED_KRUSKAL, "Java");

  it("baseline: raw model output really is one line", () => {
    expect(REAL_COLLAPSED_KRUSKAL.includes("\n")).toBe(false);
    expect(REAL_COLLAPSED_KRUSKAL.length).toBeGreaterThan(1000);
  });

  it("normalizes into many indented lines", () => {
    const lines = fixed.split("\n");
    expect(lines.length).toBeGreaterThan(25);
    expect(lines.filter((l) => /^ +\S/.test(l)).length).toBeGreaterThan(20);
    expect(Math.max(...lines.map((l) => l.length))).toBeLessThan(120);
  });

  it("keeps for/if headers and string literals intact", () => {
    expect(fixed).toContain("for (int i = 0; i < vertices; i++) {");
    expect(fixed).toContain("for (Edge e : edges) {");
    expect(fixed).toContain('System.out.println("Minimum Spanning Tree weight: " + totalWeight);');
  });

  it("balances braces", () => {
    expect(fixed.split("{").length).toBe(fixed.split("}").length);
  });

  it("renders distinct source lines into the PDF", () => {
    const doc = buildSinglePracticalPdf(
      "Data Structures",
      1,
      { aim: "Kruskal MST", code: fixed },
      "Java"
    );
    const text = pdfText(doc);
    expect(text).toContain("public class KruskalMST {");
    expect(text).toContain("private static int find(int i) {");
    expect(text).toContain("int rootX = find(x);");
  });
});
