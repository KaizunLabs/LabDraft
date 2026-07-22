import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/ai/client", () => ({
  generateParsed: vi.fn()
}));

import { generateParsed } from "@/lib/ai/client";
import { buildParsePracticalsPrompt } from "@/lib/parse-practicals-prompt";

describe("buildParsePracticalsPrompt", () => {
  it("states the aim-counting rule and worked examples for both source kinds", () => {
    for (const kind of ["pasted", "file"] as const) {
      const prompt = buildParsePracticalsPrompt("some input text", kind);
      expect(prompt).toMatch(/count how many distinct/i);
      expect(prompt).toMatch(/never merge two distinct tasks/i);
      expect(prompt).toContain("Worked example");
    }
  });

  it("embeds the input text inside a user_text tag", () => {
    const prompt = buildParsePracticalsPrompt("Write a program to reverse a string.", "pasted");
    expect(prompt).toContain("<user_text>Write a program to reverse a string.</user_text>");
  });
});

describe("POST /api/parse-practicals — multi-aim fan-out", () => {
  function makeRequest(body: unknown, ip: string): Request {
    return new Request("http://localhost/api/parse-practicals", {
      method: "POST",
      headers: { "content-type": "application/json", "x-real-ip": ip },
      body: JSON.stringify(body)
    });
  }

  it("returns all 6 practicals for an unnumbered, blank-line-separated paste of 6 aims", async () => {
    const { POST } = await import("@/app/api/parse-practicals/route");

    const sixPracticals = Array.from({ length: 6 }, (_, i) => ({
      number: i + 1,
      aim: `Write a program to solve task number ${i + 1}.`
    }));
    vi.mocked(generateParsed).mockResolvedValueOnce({
      ok: true,
      data: { practicals: sixPracticals, confidence: "high", reason: "" }
    });

    const text = sixPracticals.map((p) => p.aim).join("\n\n");
    const res = await POST(makeRequest({ text }, "203.0.113.11"));

    expect(res.status).toBe(200);
    const body = (await res.json()) as { practicals: { number: number; aim: string }[] };
    expect(body.practicals).toHaveLength(6);
    expect(body.practicals.map((p) => p.number)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it("surfaces low confidence without dropping any of the parsed aims", async () => {
    const { POST } = await import("@/app/api/parse-practicals/route");

    const sevenPracticals = Array.from({ length: 7 }, (_, i) => ({
      number: i + 1,
      aim: `Task ${i + 1} description.`
    }));
    vi.mocked(generateParsed).mockResolvedValueOnce({
      ok: true,
      data: { practicals: sevenPracticals, confidence: "low", reason: "unstructured text" }
    });

    const res = await POST(makeRequest({ text: "some messy pasted text" }, "203.0.113.12"));

    expect(res.status).toBe(200);
    const body = (await res.json()) as { practicals: unknown[]; confidence: string };
    expect(body.practicals).toHaveLength(7);
    expect(body.confidence).toBe("low");
  });
});
