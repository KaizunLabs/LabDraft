import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Per-technology code sections for a multi-technology (stack) practical.
 *
 * Drives the REAL /api/generate route so the schema it sends and the parser it
 * builds are the ones under test; only the model call itself is stubbed, by
 * capturing the prompt and the parser `generateParsed` was handed and feeding
 * the parser a canned response.
 *
 * The bug this covers: a stack job used to be forced through one `code: string`
 * field, so three languages were merged into an unlabelled blob AND normalized
 * under the joined language name "Python + HTML + CSS" — where the `#`
 * comment-stripper truncated CSS hex colours and the `//` stripper was skipped
 * because the joined name contains "python".
 */

type Captured = {
  prompt: string;
  parse: (content: string) => unknown;
};

const captured: Captured[] = [];

vi.mock("@/lib/ai/client", () => ({
  generateParsed: vi.fn(async (prompt: string, _opts: unknown, parse: (c: string) => unknown) => {
    captured.push({ prompt, parse });
    return { ok: true as const, data: {} };
  }),
  providerPoolExhausted: () => ({ exhausted: false, retryAfterMs: null }),
  generateCompletion: vi.fn()
}));

/** Every call gets its own client IP. The route's per-IP rate limit and its
 *  3s duplicate-body suppression are both real and both would otherwise deny
 *  the second identical request in a test file that sends many. */
let callSeq = 0;

async function callRoute(body: Record<string, unknown>) {
  callSeq += 1;
  const { POST } = await import("@/app/api/generate/route");
  const response = await POST(
    new Request("http://localhost/api/generate", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-forwarded-for": `10.${Math.floor(callSeq / 250)}.0.${callSeq % 250}`
      },
      body: JSON.stringify(body)
    })
  );
  // Fail loudly rather than leaving a confusing "captured[0] is undefined"
  // further down if a guard ever denies the request.
  if (response.status !== 200) {
    throw new Error(`route denied the request: ${response.status} ${await response.text()}`);
  }
  return response;
}

const STACK_BODY = {
  subject: "Web Technologies",
  practicalNumber: 1,
  aim: "Build a landing page",
  language: "Python + HTML + CSS",
  sections: ["aim", "code"],
  environment: "ide"
};

beforeEach(() => {
  captured.length = 0;
});

describe("stack job asks for separated per-technology code", () => {
  it("emits codeBlocks in the schema instead of a single code string", async () => {
    await callRoute(STACK_BODY);
    const { prompt } = captured[0];

    expect(prompt).toContain('"codeBlocks"');
    // The merged single-string field is gone for this practical.
    expect(prompt).not.toMatch(/^\s*"code":/m);
    // Every selected technology is named in the required order.
    expect(prompt).toContain('"Python", "HTML", "CSS"');
    expect(prompt).toContain("SEPARATE block per technology");
  });

  it("keeps a single-language job on the flat code field, unchanged", async () => {
    await callRoute({ ...STACK_BODY, language: "Python" });
    const { prompt } = captured[0];

    expect(prompt).toContain('"code": string');
    expect(prompt).not.toContain("codeBlocks");
  });
});

describe("the parser splits, labels and normalizes per technology", () => {
  async function parseStack(model: unknown) {
    await callRoute(STACK_BODY);
    return captured[0].parse(JSON.stringify(model)) as {
      codeBlocks?: { technology: string; label: string | null; code: string }[];
    } | null;
  }

  it("returns one labelled block per technology, in selection order", async () => {
    const result = await parseStack({
      aim: "Build a landing page",
      // Deliberately out of order, to prove the recombine is by selection.
      codeBlocks: [
        { technology: "CSS", label: null, code: ".hero { color: #ff0000; }" },
        { technology: "Python", label: "app.py", code: "from flask import Flask\napp = Flask(__name__)" },
        { technology: "HTML", label: null, code: "<html><body><h1>Landing</h1></body></html>" }
      ]
    });

    expect(result?.codeBlocks?.map((b) => b.technology)).toEqual(["Python", "HTML", "CSS"]);
    expect(result?.codeBlocks?.[0].label).toBe("app.py");
    expect(result?.codeBlocks?.[1].label).toBeNull();
  });

  it("normalizes each block under its OWN language, not the joined stack name", async () => {
    const result = await parseStack({
      aim: "Build a landing page",
      codeBlocks: [
        { technology: "Python", label: null, code: "x = 1  # a comment\nprint(x)" },
        { technology: "HTML", label: null, code: "<!-- a comment -->\n<h1>Hi</h1>" },
        { technology: "CSS", label: null, code: "// accent\n.hero { color: #ff0000; }" }
      ]
    });
    const byTech = Object.fromEntries(
      (result?.codeBlocks ?? []).map((b) => [b.technology, b.code])
    );

    // THE regression: under the joined name this hex colour was truncated to
    // ".hero { color:" because the `#` stripper ran on CSS.
    expect(byTech.CSS).toContain("#ff0000");
    // ...and the `//` comment survived, because the joined name contained
    // "python" so the `//` stripper was skipped. Now CSS is stripped as CSS.
    expect(byTech.CSS).not.toContain("// accent");
    // Each other block still obeys its own language's comment rules.
    expect(byTech.Python).not.toContain("# a comment");
    expect(byTech.Python).toContain("print(x)");
    expect(byTech.HTML).not.toContain("a comment");
    expect(byTech.HTML).toContain("<h1>Hi</h1>");
  });

  it("supports subdividing one technology into several labelled blocks", async () => {
    const result = await parseStack({
      aim: "Build a landing page",
      codeBlocks: [
        { technology: "Python", label: "app.py", code: "print('a')" },
        { technology: "HTML", label: "index.html", code: "<h1>Home</h1>" },
        { technology: "HTML", label: "about.html", code: "<h1>About</h1>" },
        { technology: "CSS", label: null, code: "body { margin: 0; }" }
      ]
    });

    expect(result?.codeBlocks).toHaveLength(4);
    // Both HTML blocks stay adjacent and in the order the model emitted them.
    expect(result?.codeBlocks?.slice(1, 3).map((b) => b.label)).toEqual([
      "index.html",
      "about.html"
    ]);
  });

  it("rejects a response that merged everything into one technology", async () => {
    // This is exactly what the model used to be forced to do. Returning null
    // makes generateParsed cool the provider and retry, rather than shipping a
    // blob mislabelled as one language.
    const result = await parseStack({
      aim: "Build a landing page",
      codeBlocks: [{ technology: "Python", label: null, code: "everything, merged" }]
    });
    expect(result).toBeNull();
  });

  it("rejects a block for a technology the user did not select", async () => {
    const result = await parseStack({
      aim: "Build a landing page",
      codeBlocks: [
        { technology: "Python", label: null, code: "print('a')" },
        { technology: "HTML", label: null, code: "<h1>Hi</h1>" },
        { technology: "CSS", label: null, code: "body { margin: 0; }" },
        { technology: "Rust", label: null, code: "fn main() {}" }
      ]
    });
    expect(result).toBeNull();
  });

  it("rejects a non-string or empty code value", async () => {
    expect(
      await parseStack({
        aim: "Build a landing page",
        codeBlocks: [
          { technology: "Python", label: null, code: 42 },
          { technology: "HTML", label: null, code: "<h1>Hi</h1>" },
          { technology: "CSS", label: null, code: "body { margin: 0; }" }
        ]
      })
    ).toBeNull();

    expect(
      await parseStack({
        aim: "Build a landing page",
        codeBlocks: [
          { technology: "Python", label: null, code: "   " },
          { technology: "HTML", label: null, code: "<h1>Hi</h1>" },
          { technology: "CSS", label: null, code: "body { margin: 0; }" }
        ]
      })
    ).toBeNull();
  });

  it("accepts the model's casing variations for a technology name", async () => {
    const result = await parseStack({
      aim: "Build a landing page",
      codeBlocks: [
        { technology: "python", label: null, code: "print('a')" },
        { technology: "html", label: null, code: "<h1>Hi</h1>" },
        { technology: "css", label: null, code: "body { margin: 0; }" }
      ]
    });
    // Snapped back to the user's own spelling, so headings and the normalizer
    // language agree.
    expect(result?.codeBlocks?.map((b) => b.technology)).toEqual(["Python", "HTML", "CSS"]);
  });
});

describe("single-language practicals are untouched", () => {
  it("still parses the flat code field and normalizes it as before", async () => {
    await callRoute({ ...STACK_BODY, language: "Python" });
    const result = captured[0].parse(
      JSON.stringify({ aim: "Build a landing page", code: "x = 1  # comment\nprint(x)" })
    ) as { code?: string; codeBlocks?: unknown } | null;

    expect(result?.codeBlocks).toBeUndefined();
    expect(result?.code).toContain("print(x)");
    expect(result?.code).not.toContain("# comment");
  });
});
