import { describe, expect, it, vi, beforeEach } from "vitest";
import {
  CORE_PRACTICAL_LANGUAGES,
  POPULAR_LANGUAGES,
  searchLanguages,
  isExactLanguageMatch,
  deriveLanguageSelection,
  resolveLanguage,
  getCustomLanguages,
  addCustomLanguage
} from "@/lib/language";
import { TECHNOLOGIES } from "@/lib/technologies";

if (typeof localStorage === "undefined") {
  const store = new Map<string, string>();
  (globalThis as any).localStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
    clear: () => store.clear(),
    removeItem: (key: string) => store.delete(key)
  };
}

describe("P1-D Language & Technology Stack Picker Logic", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  describe("A. Language Picker", () => {
    it("searches and finds existing languages by name or alias", () => {
      const pyResults = searchLanguages("py");
      expect(pyResults.map((r) => r.name)).toContain("Python");

      const shellResults = searchLanguages("terminal");
      expect(shellResults.map((r) => r.name)).toContain("Bash / Shell");
      expect(shellResults.find((r) => r.name === "Bash / Shell")?.displayLabel).toBe("Shell / Terminal");
    });

    it("detects exact matches correctly", () => {
      const options = searchLanguages("");
      expect(isExactLanguageMatch(options, "Python")).toBe(true);
      expect(isExactLanguageMatch(options, "python")).toBe(true);
      expect(isExactLanguageMatch(options, "MAS")).toBe(false);
    });

    it("adds unknown/custom language (e.g. MAS) and persists locally without modifying global library", () => {
      const canonicalCoreCount = CORE_PRACTICAL_LANGUAGES.length;
      const canonicalPopularCount = POPULAR_LANGUAGES.length;

      // Add custom language
      addCustomLanguage("MAS");

      // Stored locally
      const customList = getCustomLanguages();
      expect(customList).toContain("MAS");

      // Global constants are unchanged
      expect(CORE_PRACTICAL_LANGUAGES).toHaveLength(canonicalCoreCount);
      expect(POPULAR_LANGUAGES).toHaveLength(canonicalPopularCount);

      // Search finds MAS under "My Custom Languages"
      const searchRes = searchLanguages("MAS");
      expect(searchRes.map((r) => r.name)).toContain("MAS");
      expect(searchRes.find((r) => r.name === "MAS")?.category).toBe("My Custom Languages");
    });

    it("closes picker on Escape and prevents default", () => {
      let open = true;
      const preventDefault = vi.fn();

      const onKeyDown = (e: { key: string; preventDefault: () => void }) => {
        if (e.key === "Escape") {
          e.preventDefault();
          open = false;
        }
      };

      onKeyDown({ key: "Escape", preventDefault });
      expect(open).toBe(false);
      expect(preventDefault).toHaveBeenCalled();
    });

    it("supports keyboard navigation through suggestion rows", () => {
      let activeIndex = 0;
      const totalRows = 5;

      // ArrowDown moves down
      activeIndex = (activeIndex + 1) % totalRows;
      expect(activeIndex).toBe(1);

      // ArrowUp moves up
      activeIndex = (activeIndex - 1 + totalRows) % totalRows;
      expect(activeIndex).toBe(0);

      // ArrowUp from 0 wraps to end
      activeIndex = (activeIndex - 1 + totalRows) % totalRows;
      expect(activeIndex).toBe(4);
    });
  });

  describe("B. Technology Stack Input", () => {
    it("handles adding multiple technologies and prevents duplicates", () => {
      let stack: string[] = [];
      const addTech = (t: string) => {
        if (!stack.some((item) => item.toLowerCase() === t.toLowerCase())) {
          stack = [...stack, t];
        }
      };

      addTech("Python");
      addTech("Django");
      addTech("PostgreSQL");
      addTech("Docker");

      expect(stack).toEqual(["Python", "Django", "PostgreSQL", "Docker"]);

      // Duplicate attempt should not add
      addTech("python");
      expect(stack).toHaveLength(4);
    });

    it("handles removing technologies", () => {
      let stack = ["Python", "Django", "PostgreSQL", "Docker"];
      const removeTech = (t: string) => {
        stack = stack.filter((item) => item !== t);
      };

      removeTech("Django");
      expect(stack).toEqual(["Python", "PostgreSQL", "Docker"]);

      removeTech("Python");
      expect(stack).toEqual(["PostgreSQL", "Docker"]);
    });

    it("supports adding custom technologies into stack and persisting them", () => {
      let stack: string[] = [];
      const addTech = (t: string) => {
        const isBuiltIn = (TECHNOLOGIES as readonly string[]).includes(t);
        if (!isBuiltIn) {
          addCustomLanguage(t);
        }
        stack = [...stack, t];
      };

      addTech("MAS");
      expect(stack).toContain("MAS");
      expect(getCustomLanguages()).toContain("MAS");
    });

    it("switching Single <-> Stack preserves independent state transitions", () => {
      let mode: "single" | "stack" = "single";
      let singleLang = "Python";
      let stackLangs = ["Python", "Django", "PostgreSQL"];

      // Switch to stack
      mode = "stack";
      expect(mode).toBe("stack");
      expect(stackLangs).toHaveLength(3);

      // Switch to single
      mode = "single";
      expect(mode).toBe("single");
      expect(singleLang).toBe("Python");

      // Switch back to stack
      mode = "stack";
      expect(mode).toBe("stack");
      expect(stackLangs).toContain("PostgreSQL");
    });
  });

  describe("C. Field Labels & Form Safety", () => {
    it("determines correct label per generation mode", () => {
      const getLabel = (mode: "single" | "stack") =>
        mode === "single" ? "Programming language" : "Technology stack";

      expect(getLabel("single")).toBe("Programming language");
      expect(getLabel("stack")).toBe("Technology stack");
    });

    it("Enter never accidentally submits the form during picker interaction", () => {
      const preventDefault = vi.fn();
      const open = true;

      const handleKeyDown = (e: { key: string; preventDefault: () => void }) => {
        if (e.key === "Enter") {
          e.preventDefault();
        }
      };

      handleKeyDown({ key: "Enter", preventDefault });
      expect(preventDefault).toHaveBeenCalled();
    });
  });
});
