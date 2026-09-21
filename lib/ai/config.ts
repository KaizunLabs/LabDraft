/**
 * The single source of truth for AI infrastructure configuration.
 *
 * Everything tunable lives here — provider priority, models, retry limits,
 * timeouts, health/cooldown thresholds, and task routing — so behaviour can
 * be adjusted without touching the gateway, the registry, or any provider.
 * No other file in lib/ai/ hardcodes a model name, a timeout, or a threshold.
 *
 * Every value has a working default. Model overrides are accepted only when
 * paid routing is explicitly enabled; the default production policy is a
 * strict allowlist of free-tier/free-route models.
 */

import { MAX_CONCURRENT_REQUESTS } from "@/lib/bulk-limits";

/** Stable provider identifiers. Adding a provider starts here. */
export const PROVIDER_IDS = ["groq", "gemini", "openrouter", "nvidia"] as const;
export type ProviderId = (typeof PROVIDER_IDS)[number];

/** Providers permitted to serve normal production generation. NVIDIA remains
 * registered for manual diagnostics, but a configured key never makes it
 * eligible for product traffic. */
export const PRODUCTION_PROVIDER_IDS = ["groq", "gemini", "openrouter"] as const;
export type ProductionProviderId = (typeof PRODUCTION_PROVIDER_IDS)[number];

/** The only model IDs approved for the free-only production path. */
export const PRODUCTION_FREE_MODELS: Record<ProductionProviderId, string> = {
  groq: "openai/gpt-oss-120b",
  gemini: "gemini-3.8-flash",
  openrouter: "meta-llama/llama-3.3-70b-instruct:free"
};

/**
 * Logical task types the routing layer understands. Phase 6 infrastructure
 * only: every task currently resolves to the same Groq-first chain, so
 * routing is wired end-to-end without changing application behaviour. Future
 * work can re-point an individual task at a different chain by editing
 * TASK_ROUTING below and nothing else.
 */
export const TASK_TYPES = [
  "default",
  "programming-lab",
  "general-practical",
  "code-studio",
  "reviewer",
  "diagram",
  "screenshot-description",
  "json-repair",
  "validation"
] as const;
export type TaskType = (typeof TASK_TYPES)[number];

/** Reads an integer env override, falling back when unset or unparseable. */
function envInt(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

/** Reads a boolean env override ("0"/"false"/"off" are false). */
function envBool(name: string, fallback: boolean): boolean {
  const raw = process.env[name]?.trim().toLowerCase();
  if (!raw) return fallback;
  return !["0", "false", "off", "no"].includes(raw);
}

/** Paid model routing is opt-in. Unset, malformed and explicit false values
 * all preserve the production-safe free-only policy. */
export function allowPaidModels(): boolean {
  const raw = process.env.AI_ALLOW_PAID_MODELS?.trim().toLowerCase();
  return raw !== undefined && ["1", "true", "on", "yes"].includes(raw);
}

export function isProductionProvider(id: ProviderId): id is ProductionProviderId {
  return (PRODUCTION_PROVIDER_IDS as readonly ProviderId[]).includes(id);
}

export function isApprovedFreeProductionModel(id: ProviderId, model: string): boolean {
  return isProductionProvider(id) && PRODUCTION_FREE_MODELS[id] === model.trim();
}

type ModelOverride = {
  envVar: string;
  value: string;
};

function configuredModelOverride(id: ProductionProviderId): ModelOverride | null {
  const names =
    id === "groq" ? ["GROQ_MODEL", "AI_MODEL"] : id === "gemini" ? ["GEMINI_MODEL"] : ["OPENROUTER_MODEL"];
  for (const envVar of names) {
    const value = process.env[envVar]?.trim();
    if (value) return { envVar, value };
  }
  return null;
}

/** Resolve a production model without allowing an environment variable to
 * silently move a free-only deployment onto a billable model. */
export function resolveProductionModel(id: ProductionProviderId): string {
  const approved = PRODUCTION_FREE_MODELS[id];
  const override = configuredModelOverride(id);
  if (!override) return approved;
  if (allowPaidModels() || override.value === approved) return override.value;
  return approved;
}

/** Names only, never values, so diagnostics can explain a rejected override
 * without risking disclosure of arbitrary environment contents. */
export function rejectedModelOverrideEnvVar(id: ProviderId): string | null {
  if (!isProductionProvider(id) || allowPaidModels()) return null;
  const override = configuredModelOverride(id);
  return override && override.value !== PRODUCTION_FREE_MODELS[id] ? override.envVar : null;
}

/** Static, non-secret description of a provider. The API key itself is never
 *  stored here — only the NAME of the variable to read it from, so this
 *  object is always safe to log or serialize. */
export type ProviderConfig = {
  id: ProviderId;
  displayName: string;
  /** Lower number = tried first. */
  priority: number;
  /** Whether this provider is eligible for normal product inference. */
  productionEnabled: boolean;
  /** Name of the environment variable holding this provider's API key.
   *  Never the key value itself. */
  apiKeyEnvVar: string;
  /** Resolved at call time so env changes are picked up without a rebuild. */
  model: () => string;
  baseUrl: string;
  maxTokens: number;
  /** Per-attempt timeout for THIS provider, overriding the global default.
   *  Exists because providers differ wildly in cold-start behaviour: a single
   *  global value is either too tight for a cold NVIDIA endpoint or too loose
   *  to fail fast on a hung one. */
  attemptTimeoutMs?: number;
  supportsJSON: boolean;
  supportsStreaming: boolean;
  supportsImages: boolean;
  /** Advisory only — consumed by the routing layer in a future phase. */
  recommendedTasks: TaskType[];
};

export const PROVIDERS: Record<ProviderId, ProviderConfig> = {
  groq: {
    id: "groq",
    displayName: "Groq",
    priority: 1,
    productionEnabled: true,
    apiKeyEnvVar: "GROQ_API_KEY",
    // AI_MODEL remains a historical alias, but both override names are subject
    // to the same free-only policy gate.
    // NOTE (2026-08-14): llama-3.3-70b-versatile decommissioned by Groq on
    // 2026-08-16. Replaced with openai/gpt-oss-120b (131K ctx, 65K output,
    // ~500 tok/s on Groq LPU, strong JSON-schema adherence).
    model: () => resolveProductionModel("groq"),
    baseUrl: "https://api.groq.com/openai/v1",
    maxTokens: 32768,
    attemptTimeoutMs: envInt("GROQ_ATTEMPT_TIMEOUT_MS", 13_000),
    supportsJSON: true,
    supportsStreaming: true,
    supportsImages: false,
    recommendedTasks: ["programming-lab", "general-practical", "code-studio", "json-repair", "validation"]
  },
  gemini: {
    id: "gemini",
    displayName: "Google Gemini",
    priority: 2,
    productionEnabled: true,
    apiKeyEnvVar: "GEMINI_API_KEY",
    model: () => resolveProductionModel("gemini"),
    baseUrl: "https://generativelanguage.googleapis.com/v1beta",
    maxTokens: 8192,
    attemptTimeoutMs: envInt("GEMINI_ATTEMPT_TIMEOUT_MS", 13_000),
    supportsJSON: true,
    supportsStreaming: true,
    supportsImages: true,
    recommendedTasks: ["diagram", "screenshot-description", "reviewer"]
  },
  openrouter: {
    id: "openrouter",
    displayName: "OpenRouter",
    priority: 3,
    productionEnabled: true,
    apiKeyEnvVar: "OPENROUTER_API_KEY",
    model: () => resolveProductionModel("openrouter"),
    baseUrl: "https://openrouter.ai/api/v1",
    maxTokens: 32768,
    // Slowest and least reliable production provider (20-50s, frequently malformed
    // JSON), so it sits last and gets a tighter leash than its latency would
    // suggest — a slow success here is worth less than failing over.
    attemptTimeoutMs: envInt("OPENROUTER_ATTEMPT_TIMEOUT_MS", 15_000),
    supportsJSON: true,
    supportsStreaming: true,
    supportsImages: false,
    recommendedTasks: ["programming-lab", "general-practical", "reviewer"]
  },
  nvidia: {
    id: "nvidia",
    displayName: "NVIDIA NIM",
    priority: 4,
    productionEnabled: false,
    apiKeyEnvVar: "NVIDIA_API_KEY",
    // llama-3.1-70b rather than 3.3: the 3.3 endpoint is listed by /v1/models
    // but hangs indefinitely on this account tier (verified — plain curl gets
    // no response in 60s, while 3.1-70b answers in <1s). Retained only for
    // explicit manual diagnostics.
    model: () => process.env.NVIDIA_MODEL || "meta/llama-3.1-70b-instruct",
    baseUrl: "https://integrate.api.nvidia.com/v1",
    maxTokens: 32768,
    // Measured ~20s on a cold endpoint but <1s once warm. A 13s leash would
    // make every cold start a guaranteed failure, so this one gets longer.
    attemptTimeoutMs: envInt("NVIDIA_ATTEMPT_TIMEOUT_MS", 25_000),
    supportsJSON: true,
    supportsStreaming: false,
    supportsImages: false,
    recommendedTasks: []
  }
};

/**
 * Global production failover order. Only approved production providers can
 * appear here; NVIDIA remains registered for manual diagnostics only.
 *
 * Overridable end-to-end with AI_PROVIDER_ORDER (comma-separated ids), so the
 * order can be retuned in a deployment without a code change. Unknown,
 * duplicated, and production-disabled ids are ignored, and omitted approved
 * providers are appended in priority order.
 */
function resolveProviderOrder(): ProviderId[] {
  const byPriority = [...PRODUCTION_PROVIDER_IDS].sort(
    (a, b) => PROVIDERS[a].priority - PROVIDERS[b].priority
  );
  const raw = process.env.AI_PROVIDER_ORDER?.trim();
  if (!raw) return byPriority;

  const seen = new Set<ProviderId>();
  const ordered: ProviderId[] = [];
  for (const token of raw.split(",").map((t) => t.trim().toLowerCase())) {
    const id = PRODUCTION_PROVIDER_IDS.find((candidate) => candidate === token);
    if (id && !seen.has(id)) {
      seen.add(id);
      ordered.push(id);
    }
  }
  for (const id of byPriority) if (!seen.has(id)) ordered.push(id);
  return ordered;
}

export const PROVIDER_PRIORITY: ProviderId[] = resolveProviderOrder();

/**
 * Per-task provider chains. Every task deliberately points at the same
 * Groq-first order today — Phase 6 asks for the routing *infrastructure*
 * without any behaviour change. Re-pointing a task is a one-line edit here.
 */
export const TASK_ROUTING: Record<TaskType, ProviderId[]> = {
  default: PROVIDER_PRIORITY,
  "programming-lab": PROVIDER_PRIORITY,
  "general-practical": PROVIDER_PRIORITY,
  "code-studio": PROVIDER_PRIORITY,
  reviewer: PROVIDER_PRIORITY,
  diagram: PROVIDER_PRIORITY,
  "screenshot-description": PROVIDER_PRIORITY,
  "json-repair": PROVIDER_PRIORITY,
  validation: PROVIDER_PRIORITY
};

export const RETRY_CONFIG = {
  /** Attempts the caller makes for one logical request. Each attempt may walk
   *  the whole provider chain, so this is NOT a per-provider count. */
  maxAttempts: envInt("AI_MAX_ATTEMPTS", 2),
  /** Pause before retrying a transient failure (5xx, connection blip). */
  transientPauseMs: envInt("AI_TRANSIENT_PAUSE_MS", 400),
  /** Fallback pause for a 429 with no Retry-After header — long enough for a
   *  per-minute limit to plausibly clear. */
  rateLimitPauseMs: envInt("AI_RATE_LIMIT_PAUSE_MS", 3_000),
  /** Ceiling on any honoured Retry-After. A longer suggested wait cannot fit
   *  inside the route's own execution budget anyway. */
  maxRateLimitPauseMs: envInt("AI_MAX_RATE_LIMIT_PAUSE_MS", 15_000)
} as const;

export const TIMEOUT_CONFIG = {
  /** Hard ceiling on a single model call, whatever budget remains. */
  maxSingleCallMs: envInt("AI_MAX_CALL_MS", 55_000),
  /** Below this much remaining budget a call cannot realistically finish, so
   *  it is skipped rather than started and lost to the deadline. */
  minViableCallMs: envInt("AI_MIN_VIABLE_CALL_MS", 10_000),
  /** Reserved for parsing and writing the route's own JSON reply. */
  responseMarginMs: envInt("AI_RESPONSE_MARGIN_MS", 1_500),
  /**
   * Per-provider attempt ceiling — the change that makes the failover chain
   * actually reachable. Previously the first provider was handed the whole
   * remaining request budget, so one slow backend (OpenRouter at 20-50s) ate
   * the deadline and the chain never got past it ("insufficient budget
   * remaining to fail over"). Each provider now gets a short leash and the
   * next one is tried immediately. Individual providers may override this
   * (see ProviderConfig.attemptTimeoutMs).
   */
  providerAttemptMs: envInt("PROVIDER_ATTEMPT_TIMEOUT_MS", 13_000),
  /** Least budget worth handing a fallback provider. Deliberately far below
   *  minViableCallMs: once the primary has failed, a short shot at a healthy
   *  fallback beats returning nothing. */
  minFallbackCallMs: envInt("AI_MIN_FALLBACK_CALL_MS", 4_000),
  /** Budget for an out-of-band healthCheck() probe — deliberately short: a
   *  health probe must never compete with real traffic for the deadline. */
  healthCheckMs: envInt("AI_HEALTH_CHECK_MS", 5_000)
} as const;

/**
 * Bulk (multi-practical) job behaviour.
 *
 * The tension this encodes: fanning a job out across approved production
 * providers draws on their separate free-tier quotas and runs in parallel,
 * but different models write with different voice, so a distributed manual
 * can read slightly inconsistently.
 * The default therefore keeps a job on ONE model while the primary is healthy
 * (voice consistency) and only fans out when the job is big enough that quota
 * and speed matter more, or when the primary is already rate-limiting.
 */
export const BULK_CONFIG = {
  /** At or above this many practicals, distribute across healthy providers.
   *  Below it, every practical uses the normal priority-order chain. */
  distributeThreshold: envInt("BULK_DISTRIBUTE_THRESHOLD", 10),
  /** When true (default) a job stays on the top provider while it is healthy,
   *  even at/above the threshold — trading raw throughput for a consistent
   *  authorial voice across the manual. Distribution still kicks in the
   *  moment that provider starts cooling. */
  preferSingleModelWhenHealthy: envBool("PREFER_SINGLE_MODEL_WHEN_HEALTHY", true),
  /**
   * In-flight practicals in Fast mode. Hard-clamped to the server's own
   * per-IP concurrency cap: this pool sits UNDERNEATH the existing limits and
   * can never raise them, so BULK_CONCURRENCY can only ever lower it. Setting
   * it higher than the cap would just manufacture 429s for the extra
   * requests, which is why the clamp is here rather than left to the caller.
   *
   * Accurate mode ignores this entirely and stays sequential — one practical
   * at a time is what keeps the manual in one voice.
   */
  concurrency: Math.min(envInt("BULK_CONCURRENCY", MAX_CONCURRENT_REQUESTS), MAX_CONCURRENT_REQUESTS)
} as const;

export const HEALTH_CONFIG = {
  /** Consecutive failures before a provider is put in cooldown and skipped. */
  failureThreshold: envInt("AI_HEALTH_FAILURE_THRESHOLD", 3),
  /** How long a provider stays in cooldown before it is retried. Recovery is
   *  automatic: the first request after this window probes it again. */
  cooldownMs: envInt("AI_HEALTH_COOLDOWN_MS", 60_000),
  /** A rate-limited provider is parked for this long so the caller's own
   *  retry doesn't immediately hammer the same limit again. Used for a
   *  short-window (per-minute) limit. */
  rateLimitCooldownMs: envInt("AI_HEALTH_RATE_LIMIT_COOLDOWN_MS", 30_000),
  /**
   * Parked much longer when the provider reports a DAILY/quota exhaustion
   * rather than a burst limit. These are the failures that actually broke the
   * app: a 30s cooldown on an exhausted 100k-token/day tier just means every
   * subsequent request pays Groq's latency again to be told "no" for the next
   * several hours. A provider's own Retry-After still wins when it sends one.
   */
  quotaCooldownMs: envInt("AI_HEALTH_QUOTA_COOLDOWN_MS", 20 * 60_000),
  /** Repeated unparseable output cools a provider too — a model that cannot
   *  hold the JSON contract is useless for this app regardless of how
   *  healthy its transport looks. */
  malformedCooldownMs: envInt("AI_HEALTH_MALFORMED_COOLDOWN_MS", 90_000),
  malformedThreshold: envInt("AI_HEALTH_MALFORMED_THRESHOLD", 1)
} as const;
