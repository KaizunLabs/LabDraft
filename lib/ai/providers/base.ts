import { PROVIDERS, type ProviderId } from "@/lib/ai/config";
import { TIMEOUT_CONFIG } from "@/lib/ai/config";
import type {
  AiProvider,
  HealthCheckResult,
  ModelInfo,
  ProviderFailure,
  ProviderFailureKind,
  ProviderRequest,
  ProviderResult
} from "@/lib/ai/types";

/**
 * Shared building blocks for every provider.
 *
 * The goal is that a new backend is one small file: supply an id and a
 * `generate` implementation, and `defineProvider` derives the rest of the
 * `AiProvider` surface from lib/ai/config.ts. Anything that would otherwise
 * be copy-pasted between providers — HTTP status classification, Retry-After
 * parsing, error sanitization, the health probe — lives here exactly once.
 */

/** Reads the provider's API key without ever exposing it. Returns null when
 *  unset so callers can treat "not configured" as a first-class state rather
 *  than discovering it as a 401 at request time. */
export function readApiKey(id: ProviderId): string | null {
  const value = process.env[PROVIDERS[id].apiKeyEnvVar];
  return value && value.trim() ? value.trim() : null;
}

/**
 * Maps an HTTP status onto the normalized failure taxonomy. Centralized
 * because every HTTP-based provider needs exactly this mapping, and a
 * provider disagreeing about (say) whether 403 is retryable would produce
 * confusing, inconsistent failover.
 */
export function classifyHttpStatus(status: number, message = ""): ProviderFailureKind {
  if (status === 401) return "auth";
  if ([400, 403, 422].includes(status) && /content[_ -]?(?:filter|policy)|safety[_ -]?(?:filter|block)|policy[_ -]?violation|moderation[_ -]?(?:block|reject)|block(?:ed)?\s+by\s+(?:moderation|safety|content\s+filter)/i.test(message)) {
    return "policy";
  }
  if (status === 403) return "auth";
  // Providers also use 400/422 for a deleted, retired, unsupported, or unknown
  // model. That is a provider/model incompatibility, not proof that the same
  // logical LabDraft request would fail elsewhere, so it remains failover-safe.
  if (status === 400 || status === 422) {
    if (
      /model.{0,80}(?:not found|not supported|does not exist|unavailable|invalid|retired|deprecated|decommissioned)|(?:unknown|invalid).{0,40}model|no endpoints found/i.test(
        message
      )
    ) {
      return "unavailable";
    }
    return "permanent";
  }
  if (status === 404) return "unavailable";
  if (status === 410) return "unavailable";
  if (status === 429) return "rate_limit";
  if (status === 502 || status === 503 || status === 504) return "unavailable";
  if (status >= 500) return "transient";
  // Any other unexpected 4xx: treat as permanent rather than retrying a
  // request the server has already rejected on its merits.
  return "permanent";
}

/** Classifies a thrown (non-HTTP-response) error from `fetch`. */
export function classifyThrown(err: unknown): ProviderFailure {
  const message = sanitizeMessage(err instanceof Error ? err.message : String(err));
  if (err instanceof Error && (err.name === "AbortError" || err.name === "TimeoutError")) {
    return { kind: "timeout", message };
  }
  // fetch() rejects with TypeError for DNS/TLS/connection failures.
  return { kind: "unavailable", message };
}

/** Parses a `Retry-After` header (delta-seconds or HTTP-date) into ms.
 *  Returns null when absent or unparseable so the caller applies its own
 *  default pause rather than retrying instantly. */
export function parseRetryAfterMs(headers: Headers | undefined): number | null {
  const raw = headers?.get("retry-after");
  if (!raw) return null;
  const seconds = Number(raw);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
  const whenMs = Date.parse(raw);
  return Number.isFinite(whenMs) ? Math.max(0, whenMs - Date.now()) : null;
}

/**
 * Strips anything key-shaped out of text destined for logs.
 *
 * Upstream error bodies routinely echo the request — including an
 * Authorization header or a `?key=` query parameter — so this is the single
 * chokepoint that stops a provider error from leaking a credential into the
 * log stream. Applied to every provider message before it leaves this layer.
 */
export function sanitizeMessage(message: string): string {
  return message
    .replace(/(Bearer\s+)[A-Za-z0-9._\-]+/gi, "$1[redacted]")
    .replace(/([?&](?:key|api_key|apikey|access_token)=)[^&\s"']+/gi, "$1[redacted]")
    .replace(/\b(gsk_|sk-or-|sk-|nvapi-|AIza)[A-Za-z0-9._\-]{8,}/g, "[redacted]")
    .replace(/\b(?:org|user|acct|account|project)_[A-Za-z0-9_-]+\b/gi, "[redacted-account]")
    .replace(/("(?:user_id|organization_id|project_id)"\s*:\s*")[^"]+("?)/gi, "$1[redacted]$2")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 300);
}

/** Extracts the assistant text from an OpenAI-shaped chat completion. */
export function readOpenAiContent(body: unknown): string {
  const choice = (body as { choices?: { message?: { content?: unknown } }[] })?.choices?.[0];
  const content = choice?.message?.content;
  return typeof content === "string" ? content : "";
}

/** Normalizes an OpenAI-shaped `usage` block, tolerating its absence. */
export function readOpenAiUsage(body: unknown) {
  const usage = (body as {
    usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
  })?.usage;
  if (!usage) return undefined;
  return {
    promptTokens: usage.prompt_tokens,
    completionTokens: usage.completion_tokens,
    totalTokens: usage.total_tokens
  };
}

/** What a concrete provider must supply; everything else is derived. */
export type ProviderSpec = {
  id: ProviderId;
  generate(request: ProviderRequest): Promise<ProviderResult>;
  /** Override only if presence-of-key is not the right availability test. */
  isConfigured?(): boolean;
};

/**
 * Builds a complete `AiProvider` from a spec plus lib/ai/config.ts.
 *
 * Deriving the metadata accessors here (rather than having each provider
 * declare them) means config is the single source of truth: changing a
 * model or a capability flag is a one-line edit in config.ts that every
 * consumer — registry, gateway, logs — picks up automatically.
 */
export function defineProvider(spec: ProviderSpec): AiProvider {
  const config = PROVIDERS[spec.id];

  const getModelInfo = (): ModelInfo => ({
    provider: config.id,
    displayName: config.displayName,
    model: config.model(),
    maxTokens: config.maxTokens,
    supportsJSON: config.supportsJSON,
    supportsStreaming: config.supportsStreaming,
    supportsImages: config.supportsImages,
    recommendedTasks: config.recommendedTasks
  });

  return {
    id: config.id,
    displayName: config.displayName,
    priority: config.priority,

    get model() {
      return config.model();
    },

    isConfigured: spec.isConfigured ?? (() => readApiKey(config.id) !== null),

    supportsJSON: () => config.supportsJSON,
    supportsStreaming: () => config.supportsStreaming,
    supportsImages: () => config.supportsImages,
    getModelInfo,

    async healthCheck(): Promise<HealthCheckResult> {
      const startedAt = Date.now();
      if (!this.isConfigured()) {
        return { healthy: false, latencyMs: 0, error: "not configured" };
      }
      // A minimal real completion is the only honest liveness signal: it
      // exercises auth, routing and the model itself. Kept tiny and on its
      // own short budget so a probe can never eat a request's deadline.
      const result = await spec.generate({
        prompt: "ping",
        temperature: 0,
        maxTokens: 1,
        timeoutMs: TIMEOUT_CONFIG.healthCheckMs
      });
      const latencyMs = Date.now() - startedAt;
      return result.ok
        ? { healthy: true, latencyMs }
        : { healthy: false, latencyMs, error: `${result.failure.kind}: ${result.failure.message}` };
    },

    generate: spec.generate
  };
}
