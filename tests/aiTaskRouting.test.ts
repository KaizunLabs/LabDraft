import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/ai/client", () => ({
  generateCompletion: vi.fn(),
  generateParsed: vi.fn(),
  providerPoolExhausted: vi.fn(() => ({ exhausted: false, retryAfterMs: null }))
}));

vi.mock("@/lib/file-extractor", () => ({
  MAX_UPLOAD_BYTES: 4 * 1024 * 1024,
  SUPPORTED_UPLOAD_EXTENSIONS: [".txt"],
  extractTextFromFile: vi.fn(async () => "1. Implement a queue using an array.")
}));

import { generateParsed } from "@/lib/ai/client";

function jsonRequest(path: string, body: unknown, ip: string): Request {
  return new Request(`http://localhost${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-real-ip": ip },
    body: JSON.stringify(body)
  });
}

describe("production route task propagation", () => {
  beforeEach(() => {
    vi.mocked(generateParsed).mockReset();
  });

  it("labels Engineering Lab generation as programming-lab", async () => {
    vi.mocked(generateParsed).mockResolvedValueOnce({ ok: true, data: { aim: "Implement a stack." } });
    const { POST } = await import("@/app/api/generate/route");
    const response = await POST(
      jsonRequest(
        "/api/generate",
        {
          subject: "Data Structures",
          practicalNumber: 3,
          aim: "Implement a stack using arrays.",
          language: "Python",
          sections: ["aim"]
        },
        "203.0.113.101"
      )
    );
    expect(response.status).toBe(200);
    expect(vi.mocked(generateParsed).mock.calls[0]?.[5]).toBe("programming-lab");
  });

  it("labels General Practical generation as general-practical", async () => {
    vi.mocked(generateParsed).mockResolvedValueOnce({
      ok: true,
      data: { sections: [{ title: "Aim", content: "Verify Ohm's Law.", figure: null }] }
    });
    const { POST } = await import("@/app/api/generate-general/route");
    const response = await POST(
      jsonRequest(
        "/api/generate-general",
        {
          category: "physics",
          subject: "Physics",
          practicalNumber: 2,
          title: "To verify Ohm's Law using a voltmeter and ammeter"
        },
        "203.0.113.102"
      )
    );
    expect(response.status).toBe(200);
    expect(vi.mocked(generateParsed).mock.calls[0]?.[5]).toBe("general-practical");
  });

  it("labels Code Studio generation as code-studio", async () => {
    vi.mocked(generateParsed).mockResolvedValueOnce({
      ok: true,
      data: { code: "print('hello')", output: "hello" }
    });
    const { POST } = await import("@/app/api/code-studio/route");
    const response = await POST(
      jsonRequest(
        "/api/code-studio",
        { mode: "generate", language: "Python", prompt: "Print hello" },
        "203.0.113.103"
      )
    );
    expect(response.status).toBe(200);
    expect(vi.mocked(generateParsed).mock.calls[0]?.[5]).toBe("code-studio");
  });

  it("labels pasted and uploaded practical parsing as validation", async () => {
    const parsed = {
      ok: true as const,
      data: { practicals: [{ number: 1, aim: "Implement a queue." }], confidence: "high", reason: "" }
    };
    vi.mocked(generateParsed).mockResolvedValueOnce(parsed).mockResolvedValueOnce(parsed);

    const { POST: parsePaste } = await import("@/app/api/parse-practicals/route");
    const pasteResponse = await parsePaste(
      jsonRequest(
        "/api/parse-practicals",
        { text: "1. Implement a queue using an array." },
        "203.0.113.104"
      )
    );
    expect(pasteResponse.status).toBe(200);

    const form = new FormData();
    form.set("file", new File(["1. Implement a queue using an array."], "practicals.txt", { type: "text/plain" }));
    const { POST: parseFile } = await import("@/app/api/parse-file/route");
    const fileResponse = await parseFile(
      new Request("http://localhost/api/parse-file", {
        method: "POST",
        headers: { "x-real-ip": "203.0.113.105" },
        body: form
      })
    );
    expect(fileResponse.status).toBe(200);

    expect(vi.mocked(generateParsed).mock.calls.map((call) => call[5])).toEqual(["validation", "validation"]);
  });
});
