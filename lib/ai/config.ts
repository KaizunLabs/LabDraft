/**
 * The single source of truth for AI infrastructure configuration.
 *
 * Everything tunable lives here — provider priority, models, retry limits,
 * timeouts, health/cooldown thresholds, and task routing — so behaviour can
 * be adjusted without touching the gateway, the registry, or any provider.
 * No other file in lib/ai/ hardcodes a model name, a timeout, or a threshold.
 *
 * Every value is overridable by environment variable, but every value also
 * has a working default: the app must boot and serve traffic with only
 * GROQ_API_KEY present, exactly as it did before multi-provider support.
 */

/** Stable provider identifiers. Adding a provider starts here. */
export const PROVIDER_IDS = ["groq", "gemini", "openrouter", "nvidia"] as const;
export type ProviderId = (typeof PROVIDER_IDS)[number];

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

/** Static, non-secret description of a provider. The API key itself is never
 *  stored here — only the NAME of the variable to read it from, so this
 *  object is always safe to log or serialize. */
export type ProviderConfig = {
  id: ProviderId;
  displayName: string;
  /** Lower number = tried first. */
  priority: number;
  /** Name of the environment variable holding this provider's API key.
   *  Never the key value itself. */
  apiKeyEnvVar: string;
  /** Resolved at call time so env changes are picked up without a rebuild. */
  model: () => string;
  baseUrl: string;
  maxTokens: number;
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
    apiKeyEnvVar: "GROQ_API_KEY",
    // AI_MODEL is the historical override and is still honoured first-class,
    // so existing deployments that set it keep working untouched.
    model: () => process.env.GROQ_MODEL || process.env.AI_MODEL || "llama-3.3-70b-versatile",
    baseUrl: "https://api.groq.com/openai/v1",
    maxTokens: 32768,
    supportsJSON: true,
    supportsStreaming: true,
    supportsImages: false,
    recommendedTasks: ["programming-lab", "general-practical", "code-studio", "json-repair", "validation"]
  },
  gemini: {
    id: "gemini",
    displayName: "Google Gemini",
    priority: 2,
    apiKeyEnvVar: "GEMINI_API_KEY",
    model: () => process.env.GEMINI_MODEL || "gemini-2.0-flash",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta",
    maxTokens: 8192,
    supportsJSON: true,
    supportsStreaming: true,
    supportsImages: true,
    recommendedTasks: ["diagram", "screenshot-description", "reviewer"]
  },
  openrouter: {
    id: "openrouter",
    displayName: "OpenRouter",
    priority: 3,
    apiKeyEnvVar: "OPENROUTER_API_KEY",
    model: () => process.env.OPENROUTER_MODEL || "meta-llama/llama-3.3-70b-instruct",
    baseUrl: "https://openrouter.ai/api/v1",
    maxTokens: 32768,
    supportsJSON: true,
    supportsStreaming: true,
    supportsImages: false,
    recommendedTasks: ["programming-lab", "general-practical", "reviewer"]
  },
  nvidia: {
    id: "nvidia",
    displayName: "NVIDIA NIM",
    priority: 4,
    apiKeyEnvVar: "NVIDIA_API_KEY",
    // llama-3.1-70b rather than 3.3: the 3.3 endpoint is listed by /v1/models
    // but hangs indefinitely on this account tier (verified — plain curl gets
    // no response in 60s, while 3.1-70b answers in <1s). Same 70B class, so
    // the fallback keeps comparable output quality.
    model: () => process.env.NVIDIA_MODEL || "meta/llama-3.1-70b-instruct",
    baseUrl: "https://integrate.api.nvidia.com/v1",
    maxTokens: 32768,
    supportsJSON: true,
    supportsStreaming: false,
    supportsImages: false,
    recommendedTasks: ["programming-lab", "general-practical"]
  }
};

/** Global failover order, ascending by priority. A task-specific chain in
 *  TASK_ROUTING overrides this. */
export const PROVIDER_PRIORITY: ProviderId[] = [...PROVIDER_IDS].sort(
  (a, b) => PROVIDERS[a].priority - PROVIDERS[b].priority
);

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
  /** Budget for an out-of-band healthCheck() probe — deliberately short: a
   *  health probe must never compete with real traffic for the deadline. */
  healthCheckMs: envInt("AI_HEALTH_CHECK_MS", 5_000)
} as const;

export const HEALTH_CONFIG = {
  /** Consecutive failures before a provider is put in cooldown and skipped. */
  failureThreshold: envInt("AI_HEALTH_FAILURE_THRESHOLD", 3),
  /** How long a provider stays in cooldown before it is retried. Recovery is
   *  automatic: the first request after this window probes it again. */
  cooldownMs: envInt("AI_HEALTH_COOLDOWN_MS", 60_000),
  /** A rate-limited provider is parked for this long so the caller's own
   *  retry doesn't immediately hammer the same limit again. */
  rateLimitCooldownMs: envInt("AI_HEALTH_RATE_LIMIT_COOLDOWN_MS", 30_000)
} as const;
