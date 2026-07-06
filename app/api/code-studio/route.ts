import {
  callGroqChat,
  checkRateLimit,
  getClientIp,
  getGroqApiKey,
  groqFailureResponse,
  isDuplicateRequest,
  jsonError,
  readJsonBody,
  releaseConcurrent,
  safeErrorResponse,
  tryAcquireConcurrent,
  validateCodeStudioInput,
  apiJson
} from "@/lib/api-security";

type StudioLanguage = "Python" | "C" | "C++" | "Java" | "Terminal/Bash" | "Linux Commands";

type GenerateResponse = {
  code: string;
  output: string;
};

function extractJson(text: string): string {
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/```$/i, "");
  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");
  if (firstBrace >= 0 && lastBrace > firstBrace) return cleaned.slice(firstBrace, lastBrace + 1);
  return cleaned;
}

function getLanguageGuidance(language: StudioLanguage): string {
  switch (language) {
    case "Python":
      return "Use Python syntax and standard runtime behavior.";
    case "C":
      return "Use C syntax and typical GCC/Clang terminal behavior.";
    case "C++":
      return "Use C++ syntax and typical g++ runtime behavior.";
    case "Java":
      return "Use Java syntax and typical JDK console behavior.";
    case "Terminal/Bash":
      return "Use shell script/Bash semantics and standard terminal behavior.";
    case "Linux Commands":
      return "Use Linux terminal command behavior and realistic command outputs.";
    default:
      return "Use realistic language runtime behavior.";
  }
}

function parseProgramInputLines(raw: string | undefined): string[] {
  if (!raw?.trim()) return [];
  return raw
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter((l) => l.length > 0);
}

export async function POST(req: Request) {
  const ip = getClientIp(req);

  const rate = checkRateLimit(ip);
  if (!rate.ok) return jsonError(rate.error, rate.status);

  const bodyResult = await readJsonBody(req);
  if (!bodyResult.ok) return jsonError(bodyResult.error, bodyResult.status);

  if (isDuplicateRequest(ip, bodyResult.text)) {
    return jsonError("Too many requests. Please wait and try again.", 429);
  }

  const validated = validateCodeStudioInput(bodyResult.data);
  if (!validated.ok) return jsonError(validated.error, validated.status);

  const concurrent = tryAcquireConcurrent(ip);
  if (!concurrent.ok) return jsonError(concurrent.error, concurrent.status);

  try {
    const { mode, language, code, prompt, programInputs } = validated.data;
    const apiKey = getGroqApiKey();
    const guidance = getLanguageGuidance(language as StudioLanguage);
    const inputLines = parseProgramInputLines(programInputs);

    if (mode === "simulate") {
      const inputsLine =
        inputLines.length > 0 ? inputLines.map((v) => JSON.stringify(v)).join(", ") : "";

      const promptText = `
Simulate terminal output of this code. ${
        inputsLine
          ? `User inputs in order: ${inputsLine}. Show full terminal session including prompts and responses.`
          : "Show full terminal session including prompts and responses. Pick sensible defaults where input is required."
      }

Language: ${language}
Guidance: ${guidance}

Code/commands:
${code}

Task:
- Simulate exactly what would print to terminal/console after execution.
- Use the user inputs in order when the program requests them (if any were provided).
- Return ONLY raw output text (what would appear in the terminal).
- Do not explain anything.
- Do not include markdown fences.
- If there is no output, return an empty string.
`.trim();

      const groqResult = await callGroqChat(apiKey, {
        model: "llama-3.3-70b-versatile",
        messages: [{ role: "user", content: promptText }],
        temperature: 0.7,
        max_tokens: 4096
      });

      if (!groqResult.ok) {
        return groqFailureResponse(groqResult.timedOut);
      }

      const output = groqResult.content.trim();
      return apiJson({ output }, 200);
    }

    const promptText = `
You are a code generator for students.

Language: ${language}
Guidance: ${guidance}
User request: ${prompt}

Return valid JSON only in this exact schema:
{
  "code": string,
  "output": string
}

Rules:
- "code" must be complete and runnable in the chosen language context.
- "output" must be the expected terminal/console output.
- No markdown, no backticks, no extra keys.
`.trim();

    const groqResult = await callGroqChat(apiKey, {
      model: "llama-3.3-70b-versatile",
      messages: [{ role: "user", content: promptText }],
      temperature: 0.7,
      max_tokens: 4096
    });

    if (!groqResult.ok) {
      return groqFailureResponse(groqResult.timedOut);
    }

    const jsonText = extractJson(groqResult.content);
    const parsed = JSON.parse(jsonText) as GenerateResponse;

    if (typeof parsed?.code !== "string" || typeof parsed?.output !== "string") {
      return jsonError("Something went wrong. Please try again.", 502);
    }

    return apiJson(parsed, 200);
  } catch (err) {
    return safeErrorResponse(err);
  } finally {
    releaseConcurrent(ip);
  }
}
