/**
 * Real code execution via a Piston sandbox (https://github.com/engineer-man/piston).
 * Used by Code Studio so "Simulate Output" shows actual program output instead of an
 * LLM guess whenever the language is supported. Falls back to AI simulation on failure.
 *
 * The public emkc.org Piston API is whitelist-only since 2026-02-15, so the sandbox is
 * opt-in: set PISTON_URL (self-hosted instance or a whitelisted endpoint) to enable it.
 * Optionally set PISTON_API_KEY if your instance requires an Authorization header.
 */

const PISTON_TIMEOUT_MS = 15_000;
const PISTON_OUTPUT_LIMIT = 40_000;

/** Studio language → Piston runtime name. Languages absent here fall back to AI simulation. */
const PISTON_LANGUAGES: Record<string, { language: string; filename: string }> = {
  Python: { language: "python", filename: "main.py" },
  C: { language: "c", filename: "main.c" },
  "C++": { language: "c++", filename: "main.cpp" },
  Java: { language: "java", filename: "Main.java" },
  "Terminal/Bash": { language: "bash", filename: "main.sh" }
};

export function isSandboxSupported(language: string): boolean {
  return Boolean(process.env.PISTON_URL) && language in PISTON_LANGUAGES;
}

type PistonResponse = {
  compile?: { output?: string; code?: number };
  run?: { output?: string; code?: number };
};

export type SandboxExecutionResult =
  | { status: "success"; output: string }
  | { status: "compile_error" | "runtime_error"; diagnostics: string }
  | { status: "unavailable" };

function boundedOutput(value: string | undefined): string {
  const output = (value ?? "").trimEnd();
  if (output.length <= PISTON_OUTPUT_LIMIT) return output;
  return `${output.slice(0, PISTON_OUTPUT_LIMIT)}\n[output truncated]`;
}

function safeFilename(filename: string | undefined, fallback: string): string {
  return filename && /^[A-Za-z_][A-Za-z0-9_.-]{0,120}$/.test(filename) ? filename : fallback;
}

/** Executes code with status preserved. Practical generation uses this strict
 * contract so compiler/runtime diagnostics can never be mistaken for stdout. */
export async function executeInSandbox(
  language: string,
  code: string,
  stdin: string,
  filename?: string
): Promise<SandboxExecutionResult> {
  const pistonUrl = process.env.PISTON_URL || "";
  const pistonApiKey = process.env.PISTON_API_KEY || "";
  const runtime = PISTON_LANGUAGES[language];
  if (!runtime || !pistonUrl) return { status: "unavailable" };

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), PISTON_TIMEOUT_MS);

  try {
    const res = await fetch(pistonUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(pistonApiKey ? { Authorization: pistonApiKey } : {})
      },
      body: JSON.stringify({
        language: runtime.language,
        version: "*",
        files: [{ name: safeFilename(filename, runtime.filename), content: code }],
        stdin
      }),
      signal: controller.signal
    });

    if (!res.ok) {
      console.error("[LabDraft API] Piston error:", res.status, await res.text());
      return { status: "unavailable" };
    }

    const data = (await res.json()) as PistonResponse;
    if (data.compile && data.compile.code !== 0) {
      return { status: "compile_error", diagnostics: boundedOutput(data.compile.output) };
    }
    if (!data.run || typeof data.run.output !== "string") return { status: "unavailable" };
    if (data.run.code !== undefined && data.run.code !== 0) {
      return { status: "runtime_error", diagnostics: boundedOutput(data.run.output) };
    }
    return { status: "success", output: boundedOutput(data.run.output) };
  } catch (err) {
    console.error("[LabDraft API] Piston request failed:", err);
    return { status: "unavailable" };
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function runInSandbox(
  language: string,
  code: string,
  stdin: string
): Promise<{ ok: true; output: string } | { ok: false }> {
  const result = await executeInSandbox(language, code, stdin);
  if (result.status === "success") return { ok: true, output: result.output };
  // Code Studio historically surfaces diagnostics to help the student. Keep
  // that behavior while practical generation consumes the stricter status.
  if (result.status === "compile_error" || result.status === "runtime_error") {
    return { ok: true, output: result.diagnostics };
  }
  return { ok: false };
}
