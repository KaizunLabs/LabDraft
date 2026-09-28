import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { PracticalResult } from "../lib/ai-types";
import type { Branding } from "../lib/branding";
import { buildSinglePracticalPdf, type ScreenshotMap } from "../lib/labManualPdf";

const root = process.cwd();
const temp = join(root, "tmp", "pdfs");
const outputDirectory = join(root, "output", "pdf");
mkdirSync(temp, { recursive: true });
mkdirSync(outputDirectory, { recursive: true });

// The review artifact is reproducible from a clean tmp/ directory. Pillow is
// only a local QA dependency; application generation uses its own figure path.
execFileSync(process.env.DAA_PYTHON || (process.platform === "win32" ? "python" : "python3"), ["scripts/generate-daa-diagrams.py"], {
  cwd: root,
  encoding: "utf8",
  timeout: 30_000
});

const portableBin = join(root, "tmp", "jdk", "runtime", "jdk-21.0.12.1+1", "bin");
const javac = existsSync(join(portableBin, "javac.exe")) ? join(portableBin, "javac.exe") : "javac";
const java = existsSync(join(portableBin, "java.exe")) ? join(portableBin, "java.exe") : "java";
const source = join(root, "scripts", "fixtures", "AlgorithmLab.java");
const code = readFileSync(source, "utf8").trimEnd();

execFileSync(javac, ["-d", temp, source], { encoding: "utf8", timeout: 30_000 });
const stdout = execFileSync(java, ["-cp", temp, "AlgorithmLab"], {
  encoding: "utf8",
  timeout: 30_000
}).replace(/\r\n/g, "\n").trimEnd();

const expected = [
  "Subsets [1, 2, 3] (count 8): [[], [1], [1, 2], [1, 2, 3], [1, 3], [2], [2, 3], [3]]",
  "Permutations [1, 2, 3] (count 6): [[1, 2, 3], [1, 3, 2], [2, 1, 3], [2, 3, 1], [3, 1, 2], [3, 2, 1]]",
  "Subsets [1, 1, 2] (count 6): [[], [1], [1, 1], [1, 1, 2], [1, 2], [2]]",
  "Permutations [1, 1, 2] (count 3): [[1, 1, 2], [1, 2, 1], [2, 1, 1]]",
  "Empty input subsets: [[]] (count 1)",
  "Empty input permutations: [[]] (count 1)",
  "N-Queens N=1: 1 solution(s)",
  "N-Queens N=2: 0 solution(s)",
  "N-Queens N=3: 0 solution(s)",
  "N-Queens N=4: 2 solution(s)",
  "Solution 1:", ".Q..", "...Q", "Q...", "..Q.",
  "Solution 2:", "..Q.", "Q...", "...Q", ".Q.."
].join("\n");
assert.equal(stdout, expected, "The Java program's output or ordering changed unexpectedly.");

function diagramSpec(title: string, labels: string[]): string {
  const nodes = labels.map((label, index) => {
    const x = 20 + index * 160;
    return `<rect x="${x}" y="35" width="145" height="90" rx="8" fill="#f6f1ee" stroke="#b34d34" stroke-width="2"/>` +
      `<text x="${x + 72}" y="83" text-anchor="middle" font-size="14">${label}</text>`;
  }).join("");
  return `<svg viewBox="0 0 ${labels.length * 160 + 20} 160" xmlns="http://www.w3.org/2000/svg"><text x="20" y="20" font-size="16">${title}</text>${nodes}</svg>`;
}

const figures: NonNullable<PracticalResult["figures"]> = [
  {
    section: "algorithm",
    caption: "Power set choice and backtracking",
    spec: {
      tool: "diagram",
      title: "Power set recursion",
      svg: diagramSpec("Power set", ["Record subset", "Candidate?", "Duplicate?", "Include", "Recurse", "Backtrack"])
    }
  },
  {
    section: "algorithm",
    caption: "Permutation choice and backtracking",
    spec: {
      tool: "diagram",
      title: "Permutation recursion",
      svg: diagramSpec("Permutations", ["Path full?", "Candidate?", "Used?", "Append", "Recurse", "Backtrack"])
    }
  },
  {
    section: "algorithm",
    caption: "N-Queens safety and backtracking",
    spec: {
      tool: "diagram",
      title: "N-Queens search",
      svg: diagramSpec("N-Queens", ["Rows placed?", "Column?", "Unsafe?", "Place", "Recurse", "Backtrack"])
    }
  }
];

const result: PracticalResult = {
  title: "Recursion and Backtracking: Subsets, Permutations, N-Queens",
  problemStatement:
    "Use recursion and backtracking to generate a power set, distinct permutations, and N-Queens solutions. " +
    "Demonstrate the collection algorithms with [1, 2, 3], and solve a 4 x 4 board. Include duplicate, empty, and no-solution cases.",
  aim: "To implement and analyze three backtracking algorithms and verify their output on normal and edge-case inputs.",
  theory:
    "Backtracking builds a partial answer, explores a choice, and then reverses that choice before trying another. " +
    "For a power set, each recursion state is itself a valid subset. The implementation sorts the input and records the current path. " +
    "It then considers each remaining value. Equal values at the same recursion depth are skipped, so an array with repeated numbers does not produce identical value-based subsets. " +
    "Permutations also begin with sorted input. A used-position array prevents reuse of an element within one arrangement. " +
    "When equal adjacent values are encountered, a later copy is skipped until the earlier copy has been used in the current branch; this avoids repeated arrangements. " +
    "The empty array has one subset and one permutation: the empty sequence. " +
    "For N-Queens, the program places one queen per row. A candidate column is rejected if an earlier queen has the same column or lies on a diagonal. " +
    "Successful placements recurse to the next row; unsuccessful branches clear the position and continue. " +
    "A completed board is converted into strings and stored. The program reports a count even when no board satisfies the constraints. " +
    "Output order is deterministic because sorted candidates are explored from left to right. The printed transcript below was captured from the Java program, so it follows the source code's actual traversal order.",
  algorithm: [
    "1. Copy and sort the input array for subsets and permutations.",
    "2. Subsets: record a copy of the current path at every recursion state.",
    "   a. For each remaining index, skip a value equal to the previous value at the same depth.",
    "   b. Include the value, recurse from the next index, then remove it to backtrack.",
    "3. Permutations: if the path has all values, record a copy and return.",
    "   a. For each index, skip used positions and repeated values whose previous copy is unused.",
    "   b. Mark the value used, append it, recurse, then remove and unmark it.",
    "4. N-Queens: if all rows are filled, build and store the board.",
    "   a. Try each column in the current row; reject shared columns and diagonals.",
    "   b. Place a safe queen, recurse to the next row, then clear the placement.",
    "5. Print each result collection and its count, including zero-solution boards."
  ].join("\n"),
  assumptions: [
    "Input arrays may contain duplicate integers; the algorithms return distinct value-based results.",
    "An empty array has one subset and one permutation: the empty sequence.",
    "N-Queens accepts a nonnegative board size; size 0 returns zero solutions in this implementation.",
    "Sorted depth-first traversal determines the displayed order."
  ],
  complexityAnalysis: [
    { algorithm: "Power set", time: "O(n x 2^n)", auxiliarySpace: "O(n)", outputSpace: "O(n x 2^n)" },
    { algorithm: "Permutations", time: "O(n x n!)", auxiliarySpace: "O(n)", outputSpace: "O(n x n!)" },
    { algorithm: "N-Queens", time: "O(n^2 x n!) worst case", auxiliarySpace: "O(n)", outputSpace: "O(n^2 x S), S solutions" }
  ],
  testCases: [
    { scenario: "Power set, normal", input: "[1, 2, 3]", expected: "All value-based subsets", count: "8" },
    { scenario: "Power set, duplicates", input: "[1, 1, 2]", expected: "No duplicate subsets", count: "6" },
    { scenario: "Power set, empty", input: "[]", expected: "[[]]", count: "1" },
    { scenario: "Permutations, normal", input: "[1, 2, 3]", expected: "All arrangements", count: "6" },
    { scenario: "Permutations, duplicates", input: "[1, 1, 2]", expected: "No repeated arrangements", count: "3" },
    { scenario: "Permutations, empty", input: "[]", expected: "[[]]", count: "1" },
    { scenario: "N-Queens, one solution", input: "N = 1", expected: "One 1 x 1 board", count: "1" },
    { scenario: "N-Queens, no solution", input: "N = 2", expected: "No valid board", count: "0" },
    { scenario: "N-Queens, no solution", input: "N = 3", expected: "No valid board", count: "0" },
    { scenario: "N-Queens, two solutions", input: "N = 4", expected: "Two valid boards", count: "2" }
  ],
  code,
  expectedOutput: stdout,
  outputVerification: {
    status: "verified",
    engine: "local-jdk",
    note: "Compiled and run with Eclipse Temurin JDK 21 on 27 September 2026. The terminal panel is a styled rendering of captured stdout."
  },
  conclusion:
    "The program generated 8 subsets and 6 permutations for [1, 2, 3]. It removed repeated value-based results for [1, 1, 2], reported the empty-input cases, and found 0, 0, and 2 N-Queens solutions for N = 2, 3, and 4 respectively.",
  figures
};

const screenshotFiles = ["daa-subsets.png", "daa-permutations.png", "daa-nqueens.png"];
const screenshots: ScreenshotMap = {};
screenshotFiles.forEach((filename, index) => {
  const file = join(temp, filename);
  const dataUrl = `data:image/png;base64,${readFileSync(file).toString("base64")}`;
  screenshots[`1:f${index}`] = {
    dataUrl,
    width: 1400,
    height: index === 0 ? 620 : 760,
    format: "PNG"
  };
});

const branding: Branding = {
  logoDataUrl: null,
  logoW: 0,
  logoH: 0,
  logoFormat: "PNG",
  rollNo: "242",
  institution: "Parul University",
  studentName: process.env.DAA_STUDENT_NAME ?? "",
  department: process.env.DAA_DEPARTMENT ?? "",
  academicYear: process.env.DAA_ACADEMIC_YEAR ?? "",
  submissionDate: process.env.DAA_SUBMISSION_DATE ?? "",
  includeCertificate: true,
  includeIndex: true
};

const pdf = buildSinglePracticalPdf(
  "Design and Analysis of Algorithms",
  1,
  result,
  "Java",
  branding,
  undefined,
  "ide",
  screenshots,
  "windows"
);
const destination = join(outputDirectory, "LabDraft_DAA_Practical_1_revised_v2.0.3.pdf");
writeFileSync(destination, Buffer.from(pdf.output("arraybuffer")));
console.log(JSON.stringify({ destination, pages: pdf.getNumberOfPages(), stdoutLines: stdout.split("\n").length }));
