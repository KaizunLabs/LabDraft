import {
  isTerminalOs,
  MAX_INSTRUCTIONS_LENGTH,
  MAX_PROGRAMMING_AIM_LENGTH,
  normalizeSections,
  PRACTICAL_ENVIRONMENTS,
  type PracticalEnvironment,
  type PracticalSection,
  type TerminalOs
} from "./ai-types";
import { isReferenceProfile, type ReferenceProfile } from "./reference-profile";
import { isProgramInputMode } from "./program-input";
import type { ProgramInputMode } from "./ai-types";
import {
  isKnownGeneralSubject,
  getGeneralCategory,
  MAX_GENERAL_AIM_LENGTH,
  MAX_GENERAL_INSTRUCTIONS_LENGTH,
  MAX_GENERAL_TITLE_LENGTH
} from "./general-practical";
import {
  HOUR_LIMIT,
  isBulkMode,
  type BulkJobContext,
  MAX_BULK_PRACTICALS,
  MAX_CHUNK_REASSIGNMENTS,
  MAX_CONCURRENT_REQUESTS,
  MINUTE_LIMIT
} from "./bulk-limits";
import { isValidLanguageName } from "./language";
import { isValidLanguageOrStack, STACK_SEPARATOR } from "./technologies";
import {
  checkDailyBudget,
  distributedLimitsRequired,
  kvCheckRateLimit,
  kvIsDuplicate,
  kvReleaseConcurrent,
  kvTryAcquireConcurrent,
  sha256Hex
} from "./rate-limit-store";
import { providerPoolExhausted } from "./ai/client";

export { checkDailyBudget };

const MAX_BODY_BYTES = 200 * 1024;
const MINUTE_WINDOW_MS = 60_000;
const HOUR_WINDOW_MS = 3_600_000;
// Rate/concurrency ceilings now live in lib/bulk-limits.ts (client-safe) so
// the bulk runner can pace itself below the very numbers enforced here,
// instead of guessing with a magic sleep. Enforcement is unchanged and still
// happens only in this module — the client copy is advisory pacing.
const MAX_CONCURRENT = MAX_CONCURRENT_REQUESTS;
const DUPLICATE_WINDOW_MS = 3_000;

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
  return `fp:${sha256Hex(fingerprint).slice(0, 16)}`;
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

const DISTRIBUTED_UNAVAILABLE_DENY: SecurityDeny = {
  ok: false,
  status: 503,
  error: "Generation is temporarily unavailable. Please try again shortly."
};

/** KV-backed when a store is configured (limits hold across serverless
 *  instances); otherwise the in-memory per-instance fallback below. */
export async function checkRateLimit(ip: string): Promise<{ ok: true } | SecurityDeny> {
  const kv = await kvCheckRateLimit(ip, MINUTE_LIMIT, HOUR_LIMIT);
  if (kv) return kv.limited ? RATE_LIMIT_DENY : { ok: true };
  if (distributedLimitsRequired) return DISTRIBUTED_UNAVAILABLE_DENY;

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
  if (distributedLimitsRequired) return DISTRIBUTED_UNAVAILABLE_DENY;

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

/**
 * Runs the daily-spend guard and the per-IP concurrency cap together — one
 * round trip each, concurrently, instead of back-to-back — since neither
 * depends on the other's result to execute. Preserves the original
 * sequential behaviour exactly: when the daily budget is exhausted, any
 * concurrency slot speculatively acquired in parallel is released right
 * away instead of being held for a request that will never reach the AI
 * call, and the budget error still takes precedence when both would fail.
 */
export async function acquireSpendAndConcurrency(ip: string): Promise<{ ok: true } | SecurityDeny> {
  const [budget, concurrent] = await Promise.all([checkDailyBudget(), tryAcquireConcurrent(ip)]);
  if (!budget.ok) {
    if (concurrent.ok) await releaseConcurrent(ip);
    return {
      ok: false,
      status: 503,
      error: budget.reason === "unavailable"
        ? DISTRIBUTED_UNAVAILABLE_DENY.error
        : "Service is at capacity for today. Please try again tomorrow."
    };
  }
  if (!concurrent.ok) return concurrent;
  return { ok: true };
}

function hashPayload(text: string): string {
  return sha256Hex(text);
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

/**
 * Extracts a JSON object from LLM output that may be wrapped in markdown
 * fences or surrounded by prose. Uses brace-depth tracking to find the
 * outermost balanced `{…}` block, so stray braces in leading prose no
 * longer cause a bad slice.
 */
export function extractJson(text: string): string {
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/```$/i, "").trim();
  const firstBrace = cleaned.indexOf("{");
  if (firstBrace < 0) return cleaned;

  // Walk from the first '{' tracking brace depth to find its matching '}'.
  // Skips braces inside JSON string literals so embedded text doesn't
  // throw off the count.
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = firstBrace; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (escaped) { escaped = false; continue; }
    if (ch === "\\") { escaped = true; continue; }
    if (ch === '"') { inString = !inString; continue; }
    if (inString) continue;
    if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) return cleaned.slice(firstBrace, i + 1);
    }
  }
  // Unbalanced — fall back to the old first/last strategy.
  const lastBrace = cleaned.lastIndexOf("}");
  if (lastBrace > firstBrace) return cleaned.slice(firstBrace, lastBrace + 1);
  return cleaned;
}

/**
 * Maps an AI-layer failure onto a user-facing response.
 *
 * The `exhausted` case exists so a capacity problem reads as a capacity
 * problem. When every configured provider is rate-limited or cooling, a raw
 * 502/504 tells the user nothing actionable and looks like a bug in the app;
 * a 503 with a plain-language message (and, when we can estimate it, a
 * "try again in ~N minutes") is honest about what is actually happening.
 *
 * Provider names and upstream error text are deliberately NOT included —
 * those stay in the server logs (see the gateway's `status=exhausted` line).
 */
export function aiFailureResponse(timedOut: boolean, exhausted = false, rejected = false, invalidOutput = false): Response {
  if (rejected) {
    return jsonError("AI generation could not be completed for this request.", 502);
  }
  if (invalidOutput) {
    return jsonError("AI returned an incomplete or invalid practical. Please retry generation.", 502);
  }
  if (exhausted) {
    const { retryAfterMs, rateLimitRetryAfterMs } = providerPoolExhausted();
    const minutes = retryAfterMs === null ? null : Math.max(1, Math.round(retryAfterMs / 60_000));
    const when = minutes === null ? "shortly" : `in about ${minutes} minute${minutes === 1 ? "" : "s"}`;
    const response = jsonError(
      `AI generation is temporarily unavailable — all models are at capacity right now. Please try again ${when}.`,
      503
    );
    // Only advertise automatic retry when a provider is rate-limited. Auth
    // failures and retired models will not recover by waiting in this batch.
    if (rateLimitRetryAfterMs !== null && rateLimitRetryAfterMs !== undefined) {
      response.headers.set("Retry-After", String(Math.max(1, Math.ceil((rateLimitRetryAfterMs + 1000) / 1000))));
    }
    return response;
  }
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
  programInputs?: string;
  programInputMode: ProgramInputMode;
  additionalInstructions?: string;
  environment: PracticalEnvironment;
  terminalOs?: TerminalOs;
  referenceProfile?: ReferenceProfile;
  /** Position within a bulk job, plus the job's Accurate/Fast intent, used
   *  only to spread work across providers. Advisory: it can never widen
   *  quotas or bypass any guard above. */
  bulk?: BulkJobContext;
};

const MAX_PROGRAM_INPUTS_LENGTH = 1000;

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
  if (!aim) {
    return { ok: false, status: 400, error: "Invalid input provided." };
  }
  if (aim.length > MAX_PROGRAMMING_AIM_LENGTH) {
    return { ok: false, status: 400, error: `Aim is too long (max ${MAX_PROGRAMMING_AIM_LENGTH} characters).` };
  }

  if (typeof raw.language !== "string") {
    return { ok: false, status: 400, error: "Invalid input provided." };
  }
  // Accepts any resolved language name (built-in or custom — see
  // lib/language.ts), not just the built-in enum: the client always resolves
  // "Other" + its free-text field to the actual language name before this
  // request is sent, so by the time it arrives here there's nothing left to
  // special-case. A Technology Stack selection instead arrives as several
  // known technologies joined with STACK_SEPARATOR (see lib/technologies.ts)
  // — the same join Code Studio already sends — and is checked against that
  // known list rather than the permissive free-text pattern.
  const language = raw.language.trim();
  const validLanguage = language.includes(STACK_SEPARATOR)
    ? isValidLanguageOrStack(language)
    : isValidLanguageName(language);
  if (!validLanguage) {
    return { ok: false, status: 400, error: "Invalid input provided." };
  }

  // Sections are optional; when absent or malformed we default to all (back-compat).
  // Bulk position is optional and strictly advisory — it selects which
  // provider serves the request, never whether the request is allowed. Both
  // values are bounded so a hostile client cannot use them to steer routing
  // beyond the real chain length.
  let bulk: BulkJobContext | undefined;
  if (raw.bulkTotal !== undefined || raw.bulkIndex !== undefined) {
    const index = Number(raw.bulkIndex);
    const total = Number(raw.bulkTotal);
    if (
      Number.isInteger(index) &&
      Number.isInteger(total) &&
      index >= 0 &&
      total >= 1 &&
      total <= MAX_BULK_PRACTICALS &&
      index < total
    ) {
      // The job's Accurate/Fast intent, and which reassignment round this is.
      // Both are as advisory as index/total: they steer WHICH provider serves
      // the request, never whether it is served. An absent or invalid mode
      // falls back to the operator-level env defaults, which is exactly the
      // behaviour of every caller that predates this field.
      const mode = isBulkMode(raw.bulkMode) ? raw.bulkMode : undefined;
      // Clamped: a hostile client cannot walk the round-robin further than
      // the reassignment budget the runner itself is allowed.
      const rawAttempt = Number(raw.bulkAttempt);
      const attempt =
        Number.isInteger(rawAttempt) && rawAttempt >= 0
          ? Math.min(rawAttempt, MAX_CHUNK_REASSIGNMENTS)
          : 0;
      bulk = { index, total, mode, attempt };
    }
    // Silently ignored when malformed: routing is a performance concern, and
    // rejecting an otherwise-valid generation over it would be user-hostile.
  }

  const sections = normalizeSections(raw.sections);

  let programInputs: string | undefined;
  if (raw.programInputs !== undefined) {
    if (typeof raw.programInputs !== "string" || raw.programInputs.length > MAX_PROGRAM_INPUTS_LENGTH) {
      return { ok: false, status: 400, error: "Invalid input provided." };
    }
    programInputs = raw.programInputs;
  }

  const programInputMode: ProgramInputMode = isProgramInputMode(raw.programInputMode)
    ? raw.programInputMode
    : "auto";

  let additionalInstructions: string | undefined;
  if (raw.additionalInstructions !== undefined) {
    if (
      typeof raw.additionalInstructions !== "string" ||
      raw.additionalInstructions.length > MAX_INSTRUCTIONS_LENGTH
    ) {
      return { ok: false, status: 400, error: "Invalid input provided." };
    }
    additionalInstructions = raw.additionalInstructions.trim() || undefined;
  }

  // Optional and defaulted, not rejected when absent/invalid — every caller
  // that predates this field (and any malformed client value) just falls
  // back to "auto", which resolves to today's exact behavior.
  const environment: PracticalEnvironment =
    typeof raw.environment === "string" &&
    (PRACTICAL_ENVIRONMENTS as readonly string[]).includes(raw.environment)
      ? (raw.environment as PracticalEnvironment)
      : "auto";

  const terminalOs = isTerminalOs(raw.terminalOs) ? raw.terminalOs : undefined;
  const referenceProfile = isReferenceProfile(raw.referenceProfile) ? raw.referenceProfile : undefined;

  return {
    ok: true,
    data: {
      subject,
      practicalNumber,
      aim,
      language,
      sections,
      programInputs,
      programInputMode,
      additionalInstructions,
      environment,
      terminalOs,
      referenceProfile,
      bulk
    }
  };
}

export type GeneralGenerateInput = {
  category: string;
  subject: string;
  practicalNumber: number;
  title: string;
  aim?: string;
  instructions?: string;
  referenceProfile?: ReferenceProfile;
};

/** Server-side validation for /api/generate-general. Category and subject
 *  must both come from lib/general-practical.ts's configured lists — the
 *  same lists the client's selectors render — so an arbitrary string can
 *  never reach the AI prompt as a "subject". */
export function validateGeneralGenerateInput(
  body: unknown
): { ok: true; data: GeneralGenerateInput } | SecurityDeny {
  const deny: SecurityDeny = { ok: false, status: 400, error: "Invalid input provided." };
  if (!body || typeof body !== "object") return deny;

  const raw = body as Record<string, unknown>;

  if (typeof raw.category !== "string" || !getGeneralCategory(raw.category)) return deny;
  const category = raw.category;

  if (typeof raw.subject !== "string" || !isKnownGeneralSubject(category, raw.subject)) return deny;
  const subject = raw.subject;

  const practicalNumber = Number(raw.practicalNumber);
  if (!Number.isFinite(practicalNumber) || practicalNumber < 1 || practicalNumber > 100) return deny;

  if (typeof raw.title !== "string") return deny;
  const title = raw.title.trim();
  if (!title || title.length > MAX_GENERAL_TITLE_LENGTH) return deny;

  let aim: string | undefined;
  if (raw.aim !== undefined) {
    if (typeof raw.aim !== "string" || raw.aim.length > MAX_GENERAL_AIM_LENGTH) return deny;
    aim = raw.aim.trim() || undefined;
  }

  let instructions: string | undefined;
  if (raw.instructions !== undefined) {
    if (typeof raw.instructions !== "string" || raw.instructions.length > MAX_GENERAL_INSTRUCTIONS_LENGTH) {
      return deny;
    }
    instructions = raw.instructions.trim() || undefined;
  }

  let referenceProfile: ReferenceProfile | undefined;
  if (raw.referenceProfile !== undefined) {
    if (!isReferenceProfile(raw.referenceProfile)) return deny;
    referenceProfile = raw.referenceProfile as ReferenceProfile;
  }

  return { ok: true, data: { category, subject, practicalNumber, title, aim, instructions, referenceProfile } };
}

export type CodeStudioInput = {
  mode: "simulate" | "generate";
  language: string;
  code?: string;
  prompt?: string;
  programInputs?: string;
  additionalInstructions?: string;
};

export function validateCodeStudioInput(body: unknown): { ok: true; data: CodeStudioInput } | SecurityDeny {
  if (!body || typeof body !== "object") {
    return { ok: false, status: 400, error: "Invalid input provided." };
  }

  const raw = body as Record<string, unknown>;
  if (raw.mode !== "simulate" && raw.mode !== "generate") {
    return { ok: false, status: 400, error: "Invalid input provided." };
  }

  // Accepts a single known technology or up to MAX_STACK_SIZE of them joined
  // with STACK_SEPARATOR (Technology Stack mode) — see lib/technologies.ts,
  // the single list the client's selectors and this check both read from.
  if (typeof raw.language !== "string" || !isValidLanguageOrStack(raw.language)) {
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

  let additionalInstructions: string | undefined;
  if (raw.additionalInstructions !== undefined) {
    if (
      typeof raw.additionalInstructions !== "string" ||
      raw.additionalInstructions.length > MAX_INSTRUCTIONS_LENGTH
    ) {
      return { ok: false, status: 400, error: "Invalid input provided." };
    }
    additionalInstructions = raw.additionalInstructions.trim() || undefined;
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
      programInputs,
      additionalInstructions
    }
  };
}

const MAX_BULK_TEXT_BYTES = 100 * 1024;
/* Re-exported so every existing importer keeps working. The value moved to
   lib/bulk-limits.ts so the client can display it without importing this
   module, which pulls in the provider gateway. Enforcement stays here. */
export { MAX_BULK_PRACTICALS };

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
