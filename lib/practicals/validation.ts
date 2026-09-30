/**
 * Validation for the saved-practicals API.
 *
 * Follows the house pattern from lib/api-security.ts: every validator returns
 * `{ ok: true, data } | { ok: false, status, error }`, so route handlers have
 * one branch shape for every kind of rejection.
 *
 * Error messages are deliberately uniform and uninformative ("Invalid input
 * provided.") for the same reason the existing validators are — a validator
 * that explains precisely which field failed and why is a free schema
 * description for anyone probing the API.
 *
 * Pure module: no I/O, and its only import is the type vocabulary in
 * lib/lab-types.ts (itself pure). Safe to unit test and safe to include
 * anywhere.
 */
import { SAVED_LAB_TYPES, type SavedLabType } from "../lab-types";

export type ValidationDeny = { ok: false; status: number; error: string };

const deny = (error = "Invalid input provided.", status = 400): ValidationDeny => ({
  ok: false,
  status,
  error
});

export const SORT_OPTIONS = ["recent", "oldest", "favorites", "last_opened", "name"] as const;
export type SortOption = (typeof SORT_OPTIONS)[number];

export const VISIBILITIES = ["private", "unlisted", "shared"] as const;
export type Visibility = (typeof VISIBILITIES)[number];

// Mirrors the CHECK constraints in migrations 005 and 009, so a value that
// would be rejected by the database is rejected here first with a clean 400
// rather than surfacing as a constraint violation.
const MAX_TITLE = 300;
const MAX_SUBJECT = 100;
const MAX_LANGUAGE = 200;
const MAX_PROMPT = 5_000;
const MAX_RESULT_BYTES = 1_048_576;
const MAX_METADATA_BYTES = 65_536;

export const MAX_PER_PAGE = 50;
export const DEFAULT_PER_PAGE = 20;
/**
 * Offset pagination degrades linearly — the database still walks the skipped
 * rows. Capping the reachable depth bounds that cost. A personal library
 * never legitimately needs page 500; anything asking for it is either a bug
 * or a scraper.
 */
export const MAX_PAGE = 200;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function byteLength(value: unknown): number {
  return Buffer.byteLength(JSON.stringify(value) ?? "", "utf8");
}

/** Trimmed string within bounds, or null when absent. */
function optionalString(value: unknown, max: number): string | null | undefined {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (trimmed.length > max) return undefined;
  return trimmed || null;
}

// ─────────────────────────────────────────────────────────────────────────
// Save
// ─────────────────────────────────────────────────────────────────────────

export type SavePracticalInput = {
  id?: string;
  labType: SavedLabType;
  title: string;
  subject: string | null;
  language: string | null;
  prompt: string | null;
  generatedResult: Record<string, unknown>;
  metadata: Record<string, unknown>;
  aiProvider: string | null;
  aiModel: string | null;
  generationMs: number | null;
  promptVersion: string | null;
  generationVersion: string | null;
};

export function validateSaveInput(
  body: unknown
): { ok: true; data: SavePracticalInput } | ValidationDeny {
  if (!isPlainObject(body)) return deny();

  if (body.id !== undefined && (typeof body.id !== "string" || !isUuid(body.id))) return deny();

  if (typeof body.labType !== "string" || !(SAVED_LAB_TYPES as readonly string[]).includes(body.labType)) {
    return deny();
  }

  if (typeof body.title !== "string") return deny();
  const title = body.title.trim();
  if (!title || title.length > MAX_TITLE) return deny();

  const subject = optionalString(body.subject, MAX_SUBJECT);
  if (subject === undefined) return deny();
  const language = optionalString(body.language, MAX_LANGUAGE);
  if (language === undefined) return deny();
  const prompt = optionalString(body.prompt, MAX_PROMPT);
  if (prompt === undefined) return deny();

  if (!isPlainObject(body.generatedResult)) return deny();
  if (byteLength(body.generatedResult) > MAX_RESULT_BYTES) {
    return deny("That practical is too large to save.", 413);
  }

  const metadata = body.metadata === undefined ? {} : body.metadata;
  if (!isPlainObject(metadata)) return deny();
  if (byteLength(metadata) > MAX_METADATA_BYTES) return deny();

  // AI provenance is optional and advisory — it is recorded for debugging and
  // analytics (migration 009) and never influences a decision, so a malformed
  // value is dropped rather than failing the save.
  const aiProvider = optionalString(body.aiProvider, 50) ?? null;
  const aiModel = optionalString(body.aiModel, 120) ?? null;
  const promptVersion = optionalString(body.promptVersion, 50) ?? null;
  const generationVersion = optionalString(body.generationVersion, 50) ?? null;

  let generationMs: number | null = null;
  const rawMs = Number(body.generationMs);
  if (Number.isFinite(rawMs) && rawMs >= 0 && rawMs < 3_600_000) {
    generationMs = Math.round(rawMs);
  }

  return {
    ok: true,
    data: {
      labType: body.labType as SavedLabType,
      ...(typeof body.id === "string" ? { id: body.id } : {}),
      title,
      subject,
      language,
      prompt,
      generatedResult: body.generatedResult,
      metadata,
      aiProvider,
      aiModel,
      generationMs,
      promptVersion,
      generationVersion
    }
  };
}

// ─────────────────────────────────────────────────────────────────────────
// Update
// ─────────────────────────────────────────────────────────────────────────

export type UpdatePracticalInput = {
  title?: string;
  subject?: string | null;
  language?: string | null;
  prompt?: string | null;
  generatedResult?: Record<string, unknown>;
  metadata?: Record<string, unknown>;
};

/**
 * Partial by design: unsupplied fields carry forward from the previous
 * version (see create_practical_version in migration 011), so a client
 * editing only the title does not have to resend a 1 MB payload.
 */
export function validateUpdateInput(
  body: unknown
): { ok: true; data: UpdatePracticalInput } | ValidationDeny {
  if (!isPlainObject(body)) return deny();

  const data: UpdatePracticalInput = {};

  if (body.title !== undefined) {
    if (typeof body.title !== "string") return deny();
    const title = body.title.trim();
    if (!title || title.length > MAX_TITLE) return deny();
    data.title = title;
  }

  for (const [key, max] of [
    ["subject", MAX_SUBJECT],
    ["language", MAX_LANGUAGE],
    ["prompt", MAX_PROMPT]
  ] as const) {
    if (body[key] !== undefined) {
      const value = optionalString(body[key], max);
      if (value === undefined) return deny();
      data[key] = value;
    }
  }

  if (body.generatedResult !== undefined) {
    if (!isPlainObject(body.generatedResult)) return deny();
    if (byteLength(body.generatedResult) > MAX_RESULT_BYTES) {
      return deny("That practical is too large to save.", 413);
    }
    data.generatedResult = body.generatedResult;
  }

  if (body.metadata !== undefined) {
    if (!isPlainObject(body.metadata)) return deny();
    if (byteLength(body.metadata) > MAX_METADATA_BYTES) return deny();
    data.metadata = body.metadata;
  }

  // An update that changes nothing would still mint a version, cluttering the
  // history for no reason.
  if (Object.keys(data).length === 0) return deny();

  return { ok: true, data };
}

// ─────────────────────────────────────────────────────────────────────────
// Search
// ─────────────────────────────────────────────────────────────────────────

const MAX_SEARCH_TOKENS = 6;
const MAX_TOKEN_LENGTH = 40;

/**
 * Converts free text into a safe `to_tsquery` expression with prefix matching.
 *
 * `to_tsquery` parses its argument as an expression language — `&`, `|`, `!`,
 * `(`, `)` and `:` are all operators — so passing user text straight in both
 * throws on ordinary punctuation and lets a caller steer the query. Parameter
 * binding does not help, because the injection is *inside* the parameter.
 *
 * The fix is to never pass through anything that could be an operator:
 * everything is reduced to `[a-z0-9]` tokens, which cannot express any tsquery
 * syntax at all. Tokens are ANDed, and the last gets `:*` for prefix matching
 * so "prog" finds "Programming".
 *
 * Returns null when nothing survives, which callers treat as "no search
 * filter" rather than "match nothing".
 */
export function buildSearchQuery(raw: string | null | undefined): string | null {
  if (typeof raw !== "string") return null;

  const tokens = raw
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, MAX_SEARCH_TOKENS)
    .map((token) => token.slice(0, MAX_TOKEN_LENGTH));

  if (tokens.length === 0) return null;

  return tokens.map((token, i) => (i === tokens.length - 1 ? `${token}:*` : token)).join(" & ");
}

// ─────────────────────────────────────────────────────────────────────────
// List query
// ─────────────────────────────────────────────────────────────────────────

export type ListQuery = {
  page: number;
  perPage: number;
  offset: number;
  search: string | null;
  labType: SavedLabType | null;
  subject: string | null;
  language: string | null;
  /** Reserved for collaboration; only 'private' exists in practice today. */
  visibility: Visibility | null;
  favoritesOnly: boolean;
  /** Trash view: soft-deleted rows instead of live ones. */
  deleted: boolean;
  sort: SortOption;
};

function positiveInt(value: string | null, fallback: number, max: number): number {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) return fallback;
  return Math.min(parsed, max);
}

/**
 * Parses list parameters, clamping rather than rejecting.
 *
 * A malformed `page` is a client bug, not an attack, and answering it with a
 * 400 turns a cosmetic problem into a broken screen. Values are coerced into
 * range instead — the caps are what protect the database.
 */
export function parseListQuery(params: URLSearchParams): ListQuery {
  const page = positiveInt(params.get("page"), 1, MAX_PAGE);
  const perPage = positiveInt(params.get("perPage"), DEFAULT_PER_PAGE, MAX_PER_PAGE);

  const rawLabType = params.get("labType");
  const labType =
    rawLabType && (SAVED_LAB_TYPES as readonly string[]).includes(rawLabType)
      ? (rawLabType as SavedLabType)
      : null;

  const rawSort = params.get("sort");
  const sort =
    rawSort && (SORT_OPTIONS as readonly string[]).includes(rawSort)
      ? (rawSort as SortOption)
      : "recent";

  const subject = params.get("subject")?.trim().slice(0, MAX_SUBJECT) || null;
  const language = params.get("language")?.trim().slice(0, MAX_LANGUAGE) || null;

  const rawVisibility = params.get("visibility");
  const visibility =
    rawVisibility && (VISIBILITIES as readonly string[]).includes(rawVisibility)
      ? (rawVisibility as Visibility)
      : null;

  return {
    page,
    perPage,
    offset: (page - 1) * perPage,
    search: buildSearchQuery(params.get("q")),
    labType,
    subject,
    language,
    visibility,
    favoritesOnly: params.get("favorites") === "true",
    deleted: params.get("deleted") === "true",
    sort
  };
}

/** UUID check, so a malformed path segment is a clean 400 rather than a
 *  Postgres cast error surfacing as a 500. */
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value);
}
