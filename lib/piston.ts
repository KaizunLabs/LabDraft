/**
 * Real code execution via a Piston sandbox (https://github.com/engineer-man/piston).
 * Used by Code Studio so "Simulate Output" shows actual program output instead of an
 * LLM guess whenever the language is supported. Falls back to AI simulation on failure.
 *
 * The public emkc.org Piston API is whitelist-only since 2026-02-15, so the sandbox is
 * opt-in: set PISTON_URL (self-hosted instance or a whitelisted endpoint) to enable it.
 * Optionally set PISTON_API_KEY if your instance requires an Authorization header.
 */

const PISTON_URL = process.env.PISTON_URL || "";
const PISTON_API_KEY = process.env.PISTON_API_KEY || "";
const PISTON_TIMEOUT_MS = 15_000;

/** Studio language → Piston runtime name. Languages absent here fall back to AI simulation. */
const PISTON_LANGUAGES: Record<string, { language: string; filename: string }> = {
  Python: { language: "python", filename: "main.py" },
  C: { language: "c", filename: "main.c" },
  "C++": { language: "c++", filename: "main.cpp" },
  Java: { language: "java", filename: "Main.java" },
  "Terminal/Bash": { language: "bash", filename: "main.sh" }
};

export function isSandboxSupported(language: string): boolean {
  return Boolean(PISTON_URL) && language in PISTON_LANGUAGES;
}

type PistonResponse = {
  compile?: { output?: string; code?: number };
  run?: { output?: string; code?: number };
};

export async function runInSandbox(
  language: string,
  code: string,
  stdin: string
): Promise<{ ok: true; output: string } | { ok: false }> {
  const runtime = PISTON_LANGUAGES[language];
  if (!runtime || !PISTON_URL) return { ok: false };

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), PISTON_TIMEOUT_MS);

  try {
    const res = await fetch(PISTON_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(PISTON_API_KEY ? { Authorization: PISTON_API_KEY } : {})
      },
      body: JSON.stringify({
        language: runtime.language,
        version: "*",
        files: [{ name: runtime.filename, content: code }],
        stdin
      }),
      signal: controller.signal
    });

    if (!res.ok) {
      console.error("[LabDraft API] Piston error:", res.status, await res.text());
      return { ok: false };
    }

    const data = (await res.json()) as PistonResponse;

    // A compile failure is still a real, useful result — show the compiler errors.
    if (data.compile && data.compile.code !== 0 && data.compile.output?.trim()) {
      return { ok: true, output: data.compile.output.trimEnd() };
    }

    if (!data.run || typeof data.run.output !== "string") {
      return { ok: false };
    }

    return { ok: true, output: data.run.output.trimEnd() };
  } catch (err) {
    console.error("[LabDraft API] Piston request failed:", err);
    return { ok: false };
  } finally {
    clearTimeout(timeoutId);
  }
}
