import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { CATALOG_SUBJECTS, SUBJECT_BRANCHES } from "@/lib/subjects/catalog";

/**
 * The subject catalog exists twice on purpose — as seed rows in migration 014
 * (the durable record, and the table custom subjects are added to) and as
 * lib/subjects/catalog.ts (shipped in the bundle so the picker filters
 * instantly and works signed out; see that file's header for why).
 *
 * Two copies of the same data is a drift bug waiting to happen, so this suite
 * is the thing that makes it safe: it re-parses the migration's INSERT
 * statements and asserts the committed TypeScript is byte-for-byte the same
 * catalog. Adding a subject to one and not the other fails here.
 *
 * It also asserts the invariants the database enforces with constraints, so a
 * bad seed is caught in `npm test` rather than by a unique-index violation
 * halfway through `supabase db push`.
 */

const MIGRATIONS = [
  "20260807120000_subject_catalog.sql",
  "20261001053733_expand_subject_catalog.sql"
].map((name) => path.join(__dirname, "..", "supabase", "migrations", name));

const BASE_SQL = readFileSync(MIGRATIONS[0], "utf8");
const SQL = MIGRATIONS.map((migration) => readFileSync(migration, "utf8")).join("\n");

type SeedBranch = { id: string; labType: string; label: string; sortOrder: number };
type SeedSubject = {
  labType: string;
  branchId: string;
  name: string;
  abbreviation: string | null;
  aliases: string[];
};

function parseBranches(sql: string): SeedBranch[] {
  const out: SeedBranch[] = [];
  const re = /^\s*\('([a-z0-9-]+)',\s*'(programming|general)',\s*'([^']+)',\s*(\d+)\)/gm;
  let m: RegExpExecArray | null;
  while ((m = re.exec(sql))) {
    out.push({ id: m[1], labType: m[2], label: m[3], sortOrder: Number(m[4]) });
  }
  return out;
}

function parseSubjects(sql: string): SeedSubject[] {
  const out: SeedSubject[] = [];
  const re =
    /^\s*\(null,\s*'(programming|general)',\s*'([a-z0-9-]+)',\s*'((?:[^']|'')+)',\s*(null|'((?:[^']|'')*)'),\s*'\{([^}]*)\}'\)/gm;
  let m: RegExpExecArray | null;
  while ((m = re.exec(sql))) {
    const raw = m[6].trim();
    // Postgres array literal: quoted elements may contain commas, bare ones
    // may not. Split on commas outside double quotes.
    const aliases = raw
      ? raw.split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/).map((a) => a.trim().replace(/^"|"$/g, ""))
      : [];
    out.push({
      labType: m[1],
      branchId: m[2],
      name: m[3].replace(/''/g, "'"),
      abbreviation: m[4] === "null" ? null : m[5].replace(/''/g, "'"),
      aliases
    });
  }
  return out;
}

const seedBranches = parseBranches(BASE_SQL);
const seedSubjects = parseSubjects(SQL);

describe("catalog parses out of the migration at all", () => {
  // Guards the parser itself: a regex that silently matches nothing would make
  // every equality assertion below trivially pass against two empty lists.
  it("finds every branch and subject", () => {
    expect(seedBranches.length).toBe(18);
    expect(seedSubjects.length).toBe(278);
  });
});

describe("lib/subjects/catalog.ts matches the additive catalog migrations", () => {
  it("has the same branches, in the same order, with the same labels", () => {
    expect(SUBJECT_BRANCHES.map((b) => ({ ...b }))).toEqual(seedBranches);
  });

  it("has the same subjects, in the same order", () => {
    const ts = CATALOG_SUBJECTS.map((s) => ({
      labType: s.labType,
      branchId: s.branchId,
      name: s.name,
      abbreviation: s.abbreviation,
      aliases: [...s.aliases]
    }));
    // Ordered by branch in the generated file; the seed is grouped the same
    // way, so a plain deep-equal also catches a subject moving branch.
    const seedOrdered = seedBranches.flatMap((b) =>
      seedSubjects.filter((s) => s.branchId === b.id)
    );
    expect(ts).toEqual(seedOrdered);
  });
});

describe("invariants the database enforces", () => {
  it("gives every subject a branch that exists with a matching lab type", () => {
    // Mirrors the composite FK (branch_id, lab_type) -> subject_branches.
    for (const s of CATALOG_SUBJECTS) {
      const branch = SUBJECT_BRANCHES.find((b) => b.id === s.branchId);
      expect(branch, `no branch ${s.branchId} for ${s.name}`).toBeDefined();
      expect(branch?.labType, `lab type mismatch for ${s.name}`).toBe(s.labType);
    }
  });

  it("has no duplicate subject name within a lab type", () => {
    // Mirrors the partial unique index subjects_global_name_key. A duplicate
    // here would abort the migration partway through the seed.
    const seen = new Map<string, string>();
    const dupes: string[] = [];
    for (const s of CATALOG_SUBJECTS) {
      const key = `${s.labType}|${s.name.toLowerCase()}`;
      if (seen.has(key)) dupes.push(`${s.name} (${seen.get(key)} and ${s.branchId})`);
      seen.set(key, s.branchId);
    }
    expect(dupes).toEqual([]);
  });

  it("keeps names, abbreviations and alias counts inside the column constraints", () => {
    for (const s of CATALOG_SUBJECTS) {
      expect(s.name.trim().length, s.name).toBeGreaterThan(0);
      expect(s.name.length, s.name).toBeLessThanOrEqual(120);
      if (s.abbreviation !== null) {
        expect(s.abbreviation.length, s.abbreviation).toBeGreaterThanOrEqual(1);
        expect(s.abbreviation.length, s.abbreviation).toBeLessThanOrEqual(20);
      }
      expect(s.aliases.length, s.name).toBeLessThanOrEqual(10);
    }
  });

  it("uses only branch ids the slug constraint accepts", () => {
    for (const b of SUBJECT_BRANCHES) {
      expect(b.id, b.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(b.label.length, b.label).toBeLessThanOrEqual(100);
    }
  });

  it("never seeds a Code Studio row", () => {
    // subject_branches_lab_type_supported / subjects_lab_type_supported.
    for (const b of SUBJECT_BRANCHES) expect(b.labType).not.toBe("code_studio");
    for (const s of CATALOG_SUBJECTS) expect(s.labType).not.toBe("code_studio");
  });
});

describe("catalog shape the picker depends on", () => {
  it("covers both generators", () => {
    const eng = CATALOG_SUBJECTS.filter((s) => s.labType === "programming");
    const gen = CATALOG_SUBJECTS.filter((s) => s.labType === "general");
    expect(eng.length).toBeGreaterThan(150);
    expect(gen.length).toBeGreaterThan(50);
  });

  it("carries the abbreviations students actually type", () => {
    // The brief's named examples. If a syllabus rename ever drops one of
    // these codes, the typeahead silently stops answering the query students
    // use most — so they are pinned rather than assumed.
    const byAbbr = new Map(
      CATALOG_SUBJECTS.filter((s) => s.abbreviation).map((s) => [s.abbreviation, s.name])
    );
    expect(byAbbr.get("DAA")).toBe("Design and Analysis of Algorithms");
    expect(byAbbr.get("OOP")).toBe("Object Oriented Programming");
    expect(byAbbr.get("DBMS")).toBe("Database Management Systems");
    expect(byAbbr.get("OS")).toBe("Operating Systems");
    expect(byAbbr.get("CN")).toBe("Computer Networks");
    expect(byAbbr.get("DSA")).toBe("Data Structures and Algorithms");
    expect(byAbbr.get("TOC")).toBe("Theory of Computation");
    expect(byAbbr.get("COA")).toBe("Computer Organization and Architecture");
    expect(byAbbr.get("SEPM")).toBe("Software Engineering and Project Management");
  });

  it("puts Computer Engineering subjects under the Engineering Lab Manual, not General", () => {
    // The move this whole task turns on: these used to sit in General
    // Practical's "Computer Engineering" category.
    for (const name of [
      "Artificial Intelligence",
      "Machine Learning",
      "Operating Systems",
      "Computer Networks",
      "Database Management Systems",
      "Cloud Computing"
    ]) {
      const rows = CATALOG_SUBJECTS.filter((s) => s.name === name);
      expect(rows.length, name).toBe(1);
      expect(rows[0].labType, name).toBe("programming");
    }
  });

  it("keeps General non-engineering", () => {
    const generalNames = new Set(
      CATALOG_SUBJECTS.filter((s) => s.labType === "general").map((s) => s.name)
    );
    for (const engineering of [
      "Electrical Engineering",
      "Mechanical Engineering",
      "Civil Engineering",
      "Engineering Graphics"
    ]) {
      expect(generalNames.has(engineering), `${engineering} still in General`).toBe(false);
    }
    // ...while keeping the basic sciences that belong there.
    for (const kept of ["Mathematics", "Physics", "Chemistry", "Botany", "Ayurveda"]) {
      expect(generalNames.has(kept), `${kept} missing from General`).toBe(true);
    }
  });
});
