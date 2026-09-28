import { afterEach, describe, expect, it, vi } from "vitest";
import { executeInSandbox } from "@/lib/piston";

describe("strict sandbox execution", () => {
  const previousUrl = process.env.PISTON_URL;

  afterEach(() => {
    vi.unstubAllGlobals();
    if (previousUrl === undefined) delete process.env.PISTON_URL;
    else process.env.PISTON_URL = previousUrl;
  });

  it("keeps compiler errors separate from successful stdout and uses the supplied Java filename", async () => {
    process.env.PISTON_URL = "https://sandbox.invalid/execute";
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ compile: { code: 1, output: "AlgorithmLab.java: error" } })
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await executeInSandbox("Java", "public class AlgorithmLab {}", "", "AlgorithmLab.java");
    expect(result).toEqual({ status: "compile_error", diagnostics: "AlgorithmLab.java: error" });
    const body = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    expect(body.files[0].name).toBe("AlgorithmLab.java");
  });

  it("returns only actual stdout for a successful execution", async () => {
    process.env.PISTON_URL = "https://sandbox.invalid/execute";
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: true, json: async () => ({ run: { code: 0, output: "[]\n[3]\n" } }) })
    );
    await expect(executeInSandbox("Java", "class Main {}", "")).resolves.toEqual({
      status: "success",
      output: "[]\n[3]"
    });
  });

  it("reports unavailable when no configured executor exists", async () => {
    delete process.env.PISTON_URL;
    await expect(executeInSandbox("Java", "class Main {}", "")).resolves.toEqual({ status: "unavailable" });
  });
});
