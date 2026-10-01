import { describe, expect, it } from "vitest";
import { PRACTICAL_LANGUAGES } from "@/lib/ai-types";
import { readCodeStudioDeepLink, readPracticalDeepLink, resolveGeneralSelection } from "@/lib/deep-link";
import { GENERAL_CATEGORIES } from "@/lib/general-practical";
import {
  buildCodeStudioHref,
  buildGeneralHref,
  buildProgrammingHref,
  defaultEntries,
  findEntry,
  searchEntries,
  SEARCH_ENTRIES
} from "@/lib/search-index";
import { TECHNOLOGIES } from "@/lib/technologies";

/**
 * Global search's two load-bearing promises:
 *   1. Typing a subject/language surfaces the right destinations.
 *   2. Selecting a result lands on a form with EVERY choice pre-made — the
 *      href round-trips through the same parser the pages use.
 */

const params = (href: string) => new URLSearchParams(href.slice(href.indexOf("?")));

function titles(query: string): string[] {
  return searchEntries(query).map((e) => `${e.destination}: ${e.title}`);
}

describe("search index shape", () => {
  it("gives every entry a unique id", () => {
    const ids = SEARCH_ENTRIES.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("covers every general subject in both single and multiple modes", () => {
    const subjectCount = GENERAL_CATEGORIES.reduce((total, c) => total + c.subjects.length, 0);
    const generalEntries = SEARCH_ENTRIES.filter((e) => e.product === "general-practical" && e.id.startsWith("general:"));
    expect(generalEntries.length).toBe(subjectCount * 2);
  });

  it("covers every Code Studio technology", () => {
    const studio = SEARCH_ENTRIES.filter((e) => e.id.startsWith("code-studio:"));
    expect(studio.length).toBe(TECHNOLOGIES.length);
  });

  it("never offers the 'Other' language placeholder as a destination", () => {
    expect(PRACTICAL_LANGUAGES).toContain("Other");
    expect(SEARCH_ENTRIES.some((e) => e.id.startsWith("programming:Other"))).toBe(false);
  });
});

describe("ranking", () => {
  it("surfaces both Engineering Lab Manual modes and Code Studio for a shared language", () => {
    const results = titles("Python");
    expect(results).toContain("Engineering Lab Manual: Python (Single Practical)");
    expect(results).toContain("Engineering Lab Manual: Python (Multiple Practicals)");
    expect(results).toContain("Code Studio: Python");
  });

  it("leads with the generator that owns the language, then Code Studio", () => {
    expect(titles("Python").slice(0, 3)).toEqual([
      "Engineering Lab Manual: Python (Single Practical)",
      "Engineering Lab Manual: Python (Multiple Practicals)",
      "Code Studio: Python"
    ]);
  });

  it("puts a product's own row above its contents when its name is typed", () => {
    expect(searchEntries("programming")[0].id).toBe("product:programming-lab");
    expect(searchEntries("code studio")[0].id).toBe("product:code-studio");
    expect(searchEntries("bulk")[0].id).toBe("product:bulk");
  });

  it("leads a general subject query with the General Practical generator", () => {
    const results = searchEntries("Biology");
    expect(results.length).toBeGreaterThan(0);
    expect(results[0].product).toBe("general-practical");
    expect(results.map((e) => e.title)).toEqual(
      expect.arrayContaining(["Biology (Single Practical)", "Biology (Multiple Practicals)"])
    );
  });

  it("returns both products for a technology they share", () => {
    const products = new Set(searchEntries("SQL").map((e) => e.product));
    expect(products.has("programming-lab")).toBe(true);
    expect(products.has("code-studio")).toBe(true);
  });

  it("routes curriculum aliases to the relevant Engineering subject", () => {
    const kali = searchEntries("Kali Linux");
    expect(kali[0].title).toContain("Penetration Testing and Security Tools");
    expect(kali[0].destination).toBe("Engineering Lab Manual");
    expect(kali.some((entry) => /UI\/UX/i.test(entry.title))).toBe(false);

    const image = searchEntries("Image Processing");
    expect(image[0].title).toContain("Digital Image Processing");
  });

  it("sends Physics to General Practical", () => {
    expect(searchEntries("Physics")[0].destination).toBe("General Practical");
  });

  it("matches fuzzily on a partial word", () => {
    expect(titles("micro")).toContain("General Practical: Microbiology (Single Practical)");
    expect(searchEntries("pyth").length).toBeGreaterThan(0);
  });

  it("requires every word of a multi-word query to match", () => {
    const results = searchEntries("biology multiple");
    expect(results[0].title).toBe("Biology (Multiple Practicals)");
    expect(searchEntries("biology zzzz")).toEqual([]);
  });

  it("returns nothing for a blank or unmatched query", () => {
    expect(searchEntries("   ")).toEqual([]);
    expect(searchEntries("qqqzzzxyw")).toEqual([]);
  });

  it("falls back to the products when nothing has been searched yet", () => {
    const entries = defaultEntries([]);
    expect(entries.length).toBeGreaterThan(0);
    expect(entries.map((e) => e.title)).toContain("Engineering Lab Manual");
  });

  it("puts resolvable recents first and drops stale ids", () => {
    const entries = defaultEntries(["code-studio:Python", "general:nope:Nope:single"]);
    expect(entries[0].id).toBe("code-studio:Python");
    expect(entries.some((e) => e.id.includes("nope"))).toBe(false);
  });
});

describe("deep links pre-select everything", () => {
  it("Python single practical arrives with mode and language chosen", () => {
    const entry = findEntry("programming:Python:single");
    expect(entry).toBeDefined();
    const link = readPracticalDeepLink(params(entry!.href));
    expect(link).toEqual({
      labType: "programming",
      mode: "single",
      language: "Python",
      programmingSubject: null,
      general: null
    });
  });

  it("a programming subject result pre-selects the subject and suggested language", () => {
    const entry = searchEntries("C Programming").find((row) =>
      row.title === "C Programming (Single Practical)"
    );
    const link = readPracticalDeepLink(params(entry!.href));
    expect(link.programmingSubject).toBe("C Programming");
    expect(link.language).toBe("C");
  });

  it("Biology multiple practical arrives with category, subject and mode chosen", () => {
    const entry = SEARCH_ENTRIES.find((e) => e.title === "Biology (Multiple Practicals)");
    const link = readPracticalDeepLink(params(entry!.href));
    expect(link.labType).toBe("general");
    expect(link.mode).toBe("multiple");
    expect(link.general).toEqual({ category: "life-sciences", subject: "Biology" });
  });

  it("Code Studio arrives with the language chosen", () => {
    const entry = findEntry("code-studio:Python");
    expect(readCodeStudioDeepLink(params(entry!.href))).toEqual({ language: "Python", mode: null });
  });

  it("round-trips every generated href through the parser", () => {
    for (const entry of SEARCH_ENTRIES) {
      if (entry.href.startsWith("/practical")) {
        const link = readPracticalDeepLink(params(entry.href));
        expect(link.labType).not.toBeNull();
        if (entry.id.startsWith("general:")) expect(link.general).not.toBeNull();
        if (entry.id.startsWith("programming:")) expect(link.language).not.toBeNull();
      } else if (entry.href.startsWith("/code-studio") && entry.id.startsWith("code-studio:")) {
        expect(readCodeStudioDeepLink(params(entry.href)).language).not.toBeNull();
      }
    }
  });
});

describe("deep-link parsing is defensive", () => {
  it("drops unknown values instead of pre-selecting something invalid", () => {
    const link = readPracticalDeepLink(
      new URLSearchParams("type=banana&mode=sideways&language=Brainfuck&subject=Astrology")
    );
    expect(link).toEqual({
      labType: null,
      mode: null,
      language: null,
      programmingSubject: null,
      general: null
    });
  });

  it("never resolves the free-text 'Other' language from a URL", () => {
    expect(readPracticalDeepLink(new URLSearchParams("type=programming&language=Other")).language).toBeNull();
  });

  it("rejects a subject that does not belong to the named category", () => {
    // The named category loses to the subject's real owner, which is now
    // mathematics-statistics rather than the retired science-engineering.
    expect(resolveGeneralSelection("life-sciences", "Mathematics")).toEqual({
      category: "mathematics-statistics",
      subject: "Mathematics"
    });
    expect(resolveGeneralSelection("life-sciences", "Not A Subject")).toBeNull();
  });

  it("still resolves a link saved against a retired category id", () => {
    // Links in the wild predate the non-engineering split.
    expect(resolveGeneralSelection("science-engineering", "Physics")).toEqual({
      category: "physics",
      subject: "Physics"
    });
    // Category-only: lands on a real discipline instead of degrading.
    expect(resolveGeneralSelection("science-engineering", null)).not.toBeNull();
    // A subject that moved to the Engineering Lab has no General home, so it
    // drops to the default flow exactly like any unknown value.
    expect(resolveGeneralSelection("computer-engineering", "Machine Learning")).toBeNull();
  });

  it("accepts a category on its own by pre-selecting its first subject", () => {
    expect(resolveGeneralSelection("life-sciences", null)).toEqual({
      category: "life-sciences",
      subject: GENERAL_CATEGORIES.find((c) => c.id === "life-sciences")!.subjects[0]
    });
  });

  it("ignores an unknown Code Studio technology", () => {
    expect(readCodeStudioDeepLink(new URLSearchParams("language=COBOL")).language).toBeNull();
  });

  it("omits empty params from generated hrefs", () => {
    expect(buildProgrammingHref({})).toBe("/practical?type=programming");
    expect(buildGeneralHref({ category: "life-sciences" })).toBe(
      "/practical?type=general&category=life-sciences"
    );
    expect(buildCodeStudioHref({})).toBe("/code-studio");
  });
});
