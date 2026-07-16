import { PRACTICAL_LANGUAGES, normalizeSections, type PracticalSection } from "./ai-types";
import {
  kvCheckRateLimit,
  kvIsDuplicate,
  kvReleaseConcurrent,
  kvTryAcquireConcurrent,
  sha1Hex
} from "./rate-limit-store";

export { checkDailyBudget } from "./rate-limit-store";

const MAX_BODY_BYTES = 200 * 1024;
const MINUTE_WINDOW_MS = 60_000;
const HOUR_WINDOW_MS = 3_600_000;
const MINUTE_LIMIT = 10;
// High enough that a student can run several 20-practical bulk jobs in one hour.
const HOUR_LIMIT = 150;
const MAX_CONCURRENT = 3;
const DUPLICATE_WINDOW_MS = 3_000;
export const GROQ_TIMEOUT_MS = 20_000;

type IpRecord = {
  minute: number[];
  hour: number[];
  concurrent: number;
  payloads: Map<string, number>;
};

const ipStore = new Map<string, IpRecord>();

function getRecord(ip: string): IpRecord {
  let record = ipStore.get(ip);
  if (!record) {
    record = { minute: [], hour: [], concurrent: 0, payloads: new Map() };
    ipStore.set(ip, record);
  }
  return record;
}

function pruneRecord(ip: string, record: IpRecord, now: number) {
  const minuteCutoff = now - MINUTE_WINDOW_MS;
  const hourCutoff = now - HOUR_WINDOW_MS;
  record.minute = record.minute.filter((t) => t > minuteCutoff);
  record.hour = record.hour.filter((t) => t > hourCutoff);
  for (const [hash, ts] of record.payloads.entries()) {
    if (now - ts > DUPLICATE_WINDOW_MS) {
      record.payloads.delete(hash);
    }
  }
  if (
    record.minute.length === 0 &&
    record.hour.length === 0 &&
    record.concurrent === 0 &&
    record.payloads.size === 0
  ) {
    ipStore.delete(ip);
  }
}

function cleanupStore() {
  const now = Date.now();
  for (const [ip, record] of ipStore.entries()) {
    pruneRecord(ip, record, now);
  }
}

declare global {
  // eslint-disable-next-line no-var
  var __labdraftCleanupTimer: ReturnType<typeof setInterval> | undefined;
}

if (typeof setInterval !== "undefined" && !globalThis.__labdraftCleanupTimer) {
  globalThis.__labdraftCleanupTimer = setInterval(cleanupStore, 5 * 60_000);
  // Don't keep the process alive just for cache cleanup.
  if (typeof globalThis.__labdraftCleanupTimer === "object" && "unref" in globalThis.__labdraftCleanupTimer) {
    globalThis.__labdraftCleanupTimer.unref();
  }
}

export function getClientIp(req: Request): string {
  // On Vercel x-real-ip is set by the platform and can't be spoofed by the
  // client, unlike x-forwarded-for entries appended by intermediaries.
  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  // No IP headers at all (unusual deployment): bucket by a header fingerprint
  // instead of one shared "unknown" key, so all such clients don't collectively
  // exhaust a single 10 req/min budget.
  const fingerprint = [
    req.headers.get("user-agent") ?? "",
    req.headers.get("accept-language") ?? "",
    req.headers.get("accept-encoding") ?? ""
  ].join("|");
  return `fp:${sha1Hex(fingerprint).slice(0, 16)}`;
}

export type SecurityDeny = {
  ok: false;
  status: number;
  error: string;
};

export function withApiCacheHeaders(response: Response): Response {
  response.headers.set("Cache-Control", "no-store, max-age=0");
  response.headers.set("Pragma", "no-cache");
  response.headers.set("Expires", "0");
  return response;
}

export function jsonError(error: string, status: number): Response {
  return withApiCacheHeaders(Response.json({ error }, { status }));
}

export function apiJson(data: unknown, status = 200): Response {
  return withApiCacheHeaders(Response.json(data, { status }));
}

const RATE_LIMIT_DENY: SecurityDeny = {
  ok: false,
  status: 429,
  error: "Too many requests. Please wait and try again."
};

/** KV-backed when a store is configured (limits hold across serverless
 *  instances); otherwise the in-memory per-instance fallback below. */
export async function checkRateLimit(ip: string): Promise<{ ok: true } | SecurityDeny> {
  const kv = await kvCheckRateLimit(ip, MINUTE_LIMIT, HOUR_LIMIT);
  if (kv) return kv.limited ? RATE_LIMIT_DENY : { ok: true };

  const now = Date.now();
  const record = getRecord(ip);
  pruneRecord(ip, record, now);

  if (record.minute.length >= MINUTE_LIMIT || record.hour.length >= HOUR_LIMIT) {
    return RATE_LIMIT_DENY;
  }

  record.minute.push(now);
  record.hour.push(now);
  return { ok: true };
}

export async function tryAcquireConcurrent(ip: string): Promise<{ ok: true } | SecurityDeny> {
  const deny: SecurityDeny = {
    ok: false,
    status: 429,
    error: "Too many active requests. Please wait."
  };

  const kv = await kvTryAcquireConcurrent(ip, MAX_CONCURRENT);
  if (kv) return kv.acquired ? { ok: true } : deny;

  const record = getRecord(ip);
  if (record.concurrent >= MAX_CONCURRENT) {
    return deny;
  }
  record.concurrent += 1;
  return { ok: true };
}

export async function releaseConcurrent(ip: string): Promise<void> {
  await kvReleaseConcurrent(ip);

  const record = ipStore.get(ip);
  if (!record) return;
  record.concurrent = Math.max(0, record.concurrent - 1);
  if (record.concurrent === 0) {
    pruneRecord(ip, record, Date.now());
  }
}

function hashPayload(text: string): string {
  return sha1Hex(text);
}

export async function isDuplicateRequest(ip: string, bodyText: string): Promise<boolean> {
  const hash = hashPayload(bodyText);

  const kv = await kvIsDuplicate(ip, hash, DUPLICATE_WINDOW_MS);
  if (kv !== null) return kv;

  const now = Date.now();
  const record = getRecord(ip);
  const lastSeen = record.payloads.get(hash);
  if (lastSeen !== undefined && now - lastSeen < DUPLICATE_WINDOW_MS) {
    return true;
  }
  record.payloads.set(hash, now);
  return false;
}

export async function readJsonBody(
  req: Request
): Promise<{ ok: true; text: string; data: unknown } | SecurityDeny> {
  const contentLength = req.headers.get("content-length");
  if (contentLength) {
    const size = Number.parseInt(contentLength, 10);
    if (Number.isFinite(size) && size > MAX_BODY_BYTES) {
      return { ok: false, status: 413, error: "Invalid input provided." };
    }
  }

  const text = await req.text();
  // Measure bytes, not UTF-16 code units — CJK/emoji payloads are up to 4x
  // larger on the wire than text.length suggests.
  if (Buffer.byteLength(text, "utf8") > MAX_BODY_BYTES) {
    return { ok: false, status: 413, error: "Invalid input provided." };
  }

  if (!text.trim()) {
    return { ok: false, status: 400, error: "Invalid input provided." };
  }

  try {
    return { ok: true, text, data: JSON.parse(text) as unknown };
  } catch {
    return { ok: false, status: 400, error: "Invalid input provided." };
  }
}

export function isValidUtf8Text(value: string): boolean {
  if (value.includes("\0")) return false;
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(
      new TextEncoder().encode(value)
    ) === value;
  } catch {
    return false;
  }
}

export const GROQ_MODEL = process.env.GROQ_MODEL || "llama-3.3-70b-versatile";

/**
 * Extracts a JSON object from LLM output that may be wrapped in markdown
 * fences or surrounded by prose.
 */
export function extractJson(text: string): string {
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/```$/i, "");
  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");
  if (firstBrace >= 0 && lastBrace > firstBrace) return cleaned.slice(firstBrace, lastBrace + 1);
  return cleaned;
}

export function getGroqApiKey(): string {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    throw new Error("Missing GROQ_API_KEY environment variable");
  }
  return apiKey;
}

type GroqChatBody = {
  model: string;
  messages: { role: string; content: string }[];
  temperature?: number;
  max_tokens?: number;
};

export async function callGroqChat(
  apiKey: string,
  body: GroqChatBody
): Promise<{ ok: true; content: string } | { ok: false; timedOut: boolean }> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), GROQ_TIMEOUT_MS);

  try {
    const groqRes = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify(body),
      signal: controller.signal
    });

    if (!groqRes.ok) {
      const errorBody = await groqRes.text();
      console.error("[LabDraft API] Groq error:", groqRes.status, errorBody);
      return { ok: false, timedOut: false };
    }

    const groqJson = (await groqRes.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    return { ok: true, content: groqJson.choices?.[0]?.message?.content ?? "" };
  } catch (err) {
    const timedOut = err instanceof Error && err.name === "AbortError";
    console.error("[LabDraft API] Groq request failed:", err);
    return { ok: false, timedOut };
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Calls Groq and parses/validates the response with `parse`. If the model
 * returns malformed output (parse returns null or throws), retries once —
 * a single retry materially improves success rates for JSON-mode prompts.
 */
export async function callGroqChatParsed<T>(
  apiKey: string,
  body: GroqChatBody,
  parse: (content: string) => T | null
): Promise<{ ok: true; data: T } | { ok: false; timedOut: boolean }> {
  let timedOut = false;
  for (let attempt = 0; attempt < 2; attempt++) {
    const result = await callGroqChat(apiKey, body);
    if (!result.ok) {
      timedOut = result.timedOut;
      if (timedOut) break;
      continue;
    }
    try {
      const parsed = parse(result.content);
      if (parsed !== null) return { ok: true, data: parsed };
    } catch {
      // Malformed model output — fall through to retry.
    }
    console.error("[LabDraft API] Malformed model output (attempt", attempt + 1, ")");
  }
  return { ok: false, timedOut };
}

export function groqFailureResponse(timedOut: boolean): Response {
  if (timedOut) {
    return jsonError("Request timed out. Please try again.", 504);
  }
  return jsonError("Something went wrong. Please try again.", 502);
}

export function safeErrorResponse(err: unknown): Response {
  console.error("[LabDraft API]", err);
  return jsonError("Something went wrong. Please try again.", 500);
}

export type GenerateInput = {
  subject: string;
  practicalNumber: number;
  aim: string;
  language: string;
  sections: PracticalSection[];
};

export function validateGenerateInput(body: unknown): { ok: true; data: GenerateInput } | SecurityDeny {
  if (!body || typeof body !== "object") {
    return { ok: false, status: 400, error: "Invalid input provided." };
  }

  const raw = body as Record<string, unknown>;
  if (typeof raw.subject !== "string") {
    return { ok: false, status: 400, error: "Invalid input provided." };
  }
  const subject = raw.subject.trim();
  if (!subject || subject.length > 100) {
    return { ok: false, status: 400, error: "Invalid input provided." };
  }

  const practicalNumber = Number(raw.practicalNumber);
  if (!Number.isFinite(practicalNumber) || practicalNumber < 1 || practicalNumber > 100) {
    return { ok: false, status: 400, error: "Invalid input provided." };
  }

  if (typeof raw.aim !== "string") {
    return { ok: false, status: 400, error: "Invalid input provided." };
  }
  const aim = raw.aim.trim();
  if (!aim || aim.length > 500) {
    return { ok: false, status: 400, error: "Invalid input provided." };
  }

  if (typeof raw.language !== "string") {
    return { ok: false, status: 400, error: "Invalid input provided." };
  }
  const language = raw.language.trim();
  if (!(PRACTICAL_LANGUAGES as readonly string[]).includes(language)) {
    return { ok: false, status: 400, error: "Invalid input provided." };
  }

  // Sections are optional; when absent or malformed we default to all (back-compat).
  const sections = normalizeSections(raw.sections);

  return {
    ok: true,
    data: { subject, practicalNumber, aim, language, sections }
  };
}

export type CodeStudioInput = {
  mode: "simulate" | "generate";
  language: string;
  code?: string;
  prompt?: string;
  programInputs?: string;
};

const CODE_STUDIO_LANGUAGES = new Set([
  "Python",
  "C",
  "C++",
  "Java",
  "Terminal/Bash",
  "Linux Commands"
]);

export function validateCodeStudioInput(body: unknown): { ok: true; data: CodeStudioInput } | SecurityDeny {
  if (!body || typeof body !== "object") {
    return { ok: false, status: 400, error: "Invalid input provided." };
  }

  const raw = body as Record<string, unknown>;
  if (raw.mode !== "simulate" && raw.mode !== "generate") {
    return { ok: false, status: 400, error: "Invalid input provided." };
  }

  if (typeof raw.language !== "string" || !CODE_STUDIO_LANGUAGES.has(raw.language)) {
    return { ok: false, status: 400, error: "Invalid input provided." };
  }

  let code: string | undefined;
  if (raw.code !== undefined) {
    if (typeof raw.code !== "string" || raw.code.length > 15_000) {
      return { ok: false, status: 400, error: "Invalid input provided." };
    }
    code = raw.code.trim();
  }

  let prompt: string | undefined;
  if (raw.prompt !== undefined) {
    if (typeof raw.prompt !== "string" || raw.prompt.length > 1_000) {
      return { ok: false, status: 400, error: "Invalid input provided." };
    }
    prompt = raw.prompt.trim();
  }

  let programInputs: string | undefined;
  if (raw.programInputs !== undefined) {
    if (typeof raw.programInputs !== "string" || raw.programInputs.length > 500) {
      return { ok: false, status: 400, error: "Invalid input provided." };
    }
    programInputs = raw.programInputs;
  }

  if (raw.mode === "simulate" && (!code || !code.trim())) {
    return { ok: false, status: 400, error: "Invalid input provided." };
  }
  if (raw.mode === "generate" && (!prompt || !prompt.trim())) {
    return { ok: false, status: 400, error: "Invalid input provided." };
  }

  return {
    ok: true,
    data: {
      mode: raw.mode,
      language: raw.language,
      code,
      prompt,
      programInputs
    }
  };
}

const MAX_BULK_TEXT_BYTES = 100 * 1024;
export const MAX_BULK_PRACTICALS = 20;

export function validateParsePracticalsInput(body: unknown): { ok: true; text: string } | SecurityDeny {
  if (!body || typeof body !== "object") {
    return { ok: false, status: 400, error: "Invalid input provided." };
  }

  const raw = body as Record<string, unknown>;
  if (typeof raw.text !== "string") {
    return { ok: false, status: 400, error: "Invalid input provided." };
  }

  if (raw.text.length > MAX_BULK_TEXT_BYTES) {
    return { ok: false, status: 400, error: "Invalid input provided." };
  }

  const text = raw.text.trim();
  if (!text) {
    return { ok: false, status: 400, error: "Invalid input provided." };
  }

  if (!isValidUtf8Text(text)) {
    return { ok: false, status: 400, error: "Invalid input provided." };
  }

  return { ok: true, text };
}
