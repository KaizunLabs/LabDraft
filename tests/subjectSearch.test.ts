import { describe, expect, it } from "vitest";
import {
  branchesFor,
  catalogFor,
  CUSTOM_GROUP_ID,
  flattenGroups,
  groupSubjects,
  scoreSubject,
  searchSubjects,
  subjectExists,
  type SubjectOption
} from "@/lib/subjects/search";

/**
 * The picker's promise: a student types the short form they actually use and
 * the right subject is the FIRST row, not merely present somewhere in a list
 * of forty. "Present somewhere" is what a naive substring filter gives you and
 * it is not good enough — nobody scrolls a typeahead.
 */

const ENG = catalogFor("programming");
const GEN = catalogFor("general");

const top = (query: string, pool: SubjectOption[] = ENG) => searchSubjects(pool, query)[0]?.name;

describe("abbreviations rank first", () => {
  // The brief's worked examples.
  it("puts DAA at the top for 'DAA'", () => {
    expect(top("DAA")).toBe("Design and Analysis of Algorithms");
  });

  it("puts OOP at the top for 'OOP'", () => {
    expect(top("OOP")).toBe("Object Oriented Programming");
  });

  it.each([
    ["DBMS", "Database Management Systems"],
    ["DSA", "Data Structures and Algorithms"],
    ["TOC", "Theory of Computation"],
    ["COA", "Computer Organization and Architecture"],
    ["SEPM", "Software Engineering and Project Management"],
    ["SOM", "Strength of Materials"],
    ["RCC", "Reinforced Cement Concrete"],
    ["MPMC", "Microprocessors and Microcontrollers"],
    ["CNS", "Cryptography and Network Security"],
    ["HMT", "Heat and Mass Transfer"]
  ])("puts %s at the top", (abbr, name) => {
    expect(top(abbr)).toBe(name);
  });

  it("is case insensitive", () => {
    expect(top("daa")).toBe("Design and Analysis of Algorithms");
    expect(top("dBmS")).toBe("Database Management Systems");
  });

  it("beats a name that merely starts with the same letters", () => {
    // "DC" is genuinely ambiguous: it is the exact code for Data
    // Communication (CSE) AND Digital Communication (ECE), and several other
    // subjects contain a D followed by a C. What has to hold is that the two
    // real DC subjects take BOTH top slots — which of them leads is an
    // alphabetical tiebreak and not something to pin.
    const leaders = searchSubjects(ENG, "DC").slice(0, 2).map((s) => s.name);
    expect(leaders.sort()).toEqual(["Data Communication", "Digital Communication"]);
  });

  it("keeps a shared abbreviation from crowding out an exact name", () => {
    // Typing the full name must win even when a different subject owns the
    // matching short code.
    expect(top("Digital Communication")).toBe("Digital Communication");
  });
});

describe("full names and aliases", () => {
  it("matches on the full name", () => {
    expect(top("Operating Systems")).toBe("Operating Systems");
    expect(top("machine learning")).toBe("Machine Learning");
  });

  it("matches on a prefix", () => {
    expect(top("Databa")).toBe("Database Management Systems");
  });

  it("finds a subject through an alias it is not named after", () => {
    // "FLAT" is a real syllabus name for Theory of Computation.
    expect(top("FLAT")).toBe("Theory of Computation");
    // "IC Engines" for Internal Combustion Engines.
    expect(top("IC Engines")).toBe("Internal Combustion Engines");
    // "Soil Mechanics" is how many syllabi name Geotechnical Engineering.
    expect(top("Soil Mechanics")).toBe("Geotechnical Engineering");
  });

  it("never returns an alias as the displayed name", () => {
    // Aliases are match-only; the row must show the canonical name.
    const results = searchSubjects(ENG, "rDNA");
    expect(results[0]?.name).toBe("Genetic Engineering");
  });

  it("returns nothing for a query that matches nothing", () => {
    expect(searchSubjects(ENG, "qqzzxywv")).toEqual([]);
  });

  it("returns the whole pool for an empty query, so the list is browsable", () => {
    expect(searchSubjects(ENG, "").length).toBe(ENG.length);
    expect(searchSubjects(ENG, "   ").length).toBe(ENG.length);
  });
});

describe("lab type separation", () => {
  it("keeps Computer Engineering subjects out of General", () => {
    expect(searchSubjects(GEN, "Operating Systems")).toEqual([]);
    expect(searchSubjects(GEN, "DBMS")).toEqual([]);
    expect(top("Operating Systems", ENG)).toBe("Operating Systems");
  });

  it("keeps engineering branches out of General", () => {
    const names = new Set(GEN.map((s) => s.name));
    expect(names.has("Mechanical Engineering")).toBe(false);
    expect(names.has("Civil Engineering")).toBe(false);
  });

  it("still serves General its own subjects", () => {
    expect(top("Botany", GEN)).toBe("Botany");
    expect(top("Ayurveda", GEN)).toBe("Ayurveda");
    expect(top("Organic", GEN)).toBe("Organic Chemistry");
  });
});

describe("grouping", () => {
  it("groups by branch in configured order", () => {
    const groups = groupSubjects(searchSubjects(ENG, ""), "programming");
    expect(groups.map((g) => g.label)).toEqual(branchesFor("programming").map((b) => b.label));
  });

  it("drops branches with no matching rows", () => {
    const groups = groupSubjects(searchSubjects(ENG, "DAA"), "programming");
    expect(groups.length).toBeGreaterThan(0);
    for (const g of groups) expect(g.subjects.length).toBeGreaterThan(0);
  });

  it("puts the user's own subjects first, under their own heading", () => {
    const custom: SubjectOption[] = [
      {
        source: "custom",
        branchId: "computer-science",
        labType: "programming",
        name: "Quantum Algorithms",
        abbreviation: null,
        aliases: []
      }
    ];
    const groups = groupSubjects(searchSubjects([...custom, ...ENG], ""), "programming");
    expect(groups[0].branchId).toBe(CUSTOM_GROUP_ID);
    expect(groups[0].subjects[0].name).toBe("Quantum Algorithms");
  });

  it("flattens to exactly the rows rendered, in render order", () => {
    // aria-activedescendant correctness depends on this: the keyboard index
    // and the rendered index must be the same number.
    const groups = groupSubjects(searchSubjects(ENG, "e"), "programming");
    const flat = flattenGroups(groups);
    expect(flat.length).toBe(groups.reduce((n, g) => n + g.subjects.length, 0));
    expect(flat[0]).toBe(groups[0].subjects[0]);
  });
});

describe("the Add affordance", () => {
  it("is offered for something genuinely new", () => {
    expect(subjectExists(ENG, "Quantum Cryptography Lab")).toBe(false);
  });

  it("is withheld when the subject already exists, however typed", () => {
    expect(subjectExists(ENG, "Operating Systems")).toBe(true);
    expect(subjectExists(ENG, "  operating   systems ")).toBe(true);
    // Also withheld when they typed a code that already resolves.
    expect(subjectExists(ENG, "DAA")).toBe(true);
  });

  it("is withheld for an empty query", () => {
    expect(subjectExists(ENG, "")).toBe(true);
    expect(subjectExists(ENG, "   ")).toBe(true);
  });
});

describe("scoring guards", () => {
  it("scores nothing for an empty needle", () => {
    expect(scoreSubject(ENG[0], "")).toBe(0);
  });

  it("ranks an exact name above a partial one", () => {
    const exact = ENG.find((s) => s.name === "Machine Learning")!;
    const partial = ENG.find((s) => s.name === "Deep Learning")!;
    expect(scoreSubject(exact, "machine learning")).toBeGreaterThan(
      scoreSubject(partial, "machine learning")
    );
  });
});


describe("picker display order", () => {
  it.each(["AI", "ai", "artificial", "artificial intelligence", "DSA", "DAA", "DBMS", "AI Lab"])("preserves relevance through display and keyboard flattening for %s", (query) => {
    const ranked = searchSubjects(ENG, query);
    const displayed = flattenGroups(groupSubjects(ranked, "programming", true));
    expect(displayed).toEqual(ranked);
    expect(displayed[0]?.name).toBe(query.match(/^(?:AI|artificial)/i) ? "Artificial Intelligence" : top(query));
  });
  it("ranks a weaker custom match below an exact catalog abbreviation", () => {
    const custom: SubjectOption = { ...ENG[0], name: "AI exercises", abbreviation: null, aliases: [], source: "custom" };
    const displayed = flattenGroups(groupSubjects(searchSubjects([custom, ...ENG], "AI"), "programming", true));
    expect(displayed[0].name).toBe("Artificial Intelligence");
    expect(displayed.some((item) => item.source === "custom")).toBe(true);
  });
});
