import {
  PROVIDERS,
  isApprovedFreeProductionModel,
  rejectedModelOverrideEnvVar,
  type ProviderId
} from "@/lib/ai/config";
import "@/lib/ai/providers";
import { getAllProviders } from "@/lib/ai/registry";
import type { AiProvider, ProviderFailure } from "@/lib/ai/types";

export type ProviderCheckFailureType =
  | "missing_credentials"
  | "invalid_authentication"
  | "invalid_or_unknown_model"
  | "retired_model"
  | "rate_limit"
  | "free_tier_quota_exhausted"
  | "timeout"
  | "upstream_outage"
  | "malformed_request"
  | "malformed_response"
  | "policy_rejection"
  | "successful_generation"
  | "unexpected_failure";

export type ProviderCheckReport = {
  provider: ProviderId;
  model: string;
  configured: boolean;
  productionEnabled: boolean;
  freeProductionApproved: boolean;
  rejectedModelOverrideEnvVar: string | null;
  reachable: boolean;
  success: boolean;
  latencyMs: number;
  httpStatus: number | null;
  failureType: ProviderCheckFailureType;
  error: string | null;
};

const STRUCTURED_CHECK_PROMPT =
  'Return valid JSON only in this exact schema: {"ok": true}. No markdown, explanation, or extra keys.';

/** Model IDs are operational metadata, but an arbitrary environment value is
 * not automatically safe to print. Only conventional model-id characters are
 * included in diagnostic output. */
function safeModelId(model: string): string {
  return /^[A-Za-z0-9._:/-]{1,160}$/.test(model) ? model : "[redacted-invalid-model-id]";
}

function looksLikeQuota(message: string): boolean {
  return /\b(?:TPD|RPD)\b|per\s*day|daily|free[- ]tier|quota exceeded|resource_exhausted/i.test(message);
}

function looksLikeRetiredModel(message: string): boolean {
  return /retired|deprecated|decommissioned|shut down/i.test(message);
}

function looksLikeInvalidModel(message: string): boolean {
  return /model.{0,80}(?:not found|not supported|does not exist|unavailable|invalid)|(?:unknown|invalid).{0,40}model|no endpoints found/i.test(
    message
  );
}

function classifyFailure(failure: ProviderFailure): { type: ProviderCheckFailureType; error: string } {
  if (failure.kind === "policy") return { type: "policy_rejection", error: "provider declined the content" };
  if (failure.kind === "auth") return { type: "invalid_authentication", error: "authentication rejected" };
  if (failure.kind === "rate_limit") {
    return looksLikeQuota(failure.message)
      ? { type: "free_tier_quota_exhausted", error: "free-tier quota exhausted" }
      : { type: "rate_limit", error: "provider rate limit reached" };
  }
  if (failure.kind === "timeout") return { type: "timeout", error: "provider request timed out" };
  if (failure.status === 410) return { type: "retired_model", error: "configured model is retired" };
  if (looksLikeRetiredModel(failure.message)) {
    return { type: "retired_model", error: "configured model is retired" };
  }
  if (looksLikeInvalidModel(failure.message)) {
    return { type: "invalid_or_unknown_model", error: "configured model is unavailable" };
  }
  if (failure.kind === "unavailable" || failure.kind === "transient") {
    return { type: "upstream_outage", error: "provider is temporarily unavailable" };
  }
  if (failure.kind === "permanent") {
    return { type: "malformed_request", error: "provider rejected the diagnostic request" };
  }
  return { type: "unexpected_failure", error: "provider check failed" };
}

function baseReport(provider: AiProvider): Omit<ProviderCheckReport, "reachable" | "success" | "latencyMs" | "httpStatus" | "failureType" | "error"> {
  const config = PROVIDERS[provider.id];
  return {
    provider: provider.id,
    model: safeModelId(provider.model),
    configured: provider.isConfigured(),
    productionEnabled: config.productionEnabled,
    freeProductionApproved: isApprovedFreeProductionModel(provider.id, provider.model),
    rejectedModelOverrideEnvVar: rejectedModelOverrideEnvVar(provider.id)
  };
}

export async function checkProvider(provider: AiProvider): Promise<ProviderCheckReport> {
  const base = baseReport(provider);
  if (!base.configured) {
    return {
      ...base,
      reachable: false,
      success: false,
      latencyMs: 0,
      httpStatus: null,
      failureType: "missing_credentials",
      error: "credential not configured"
    };
  }

  const startedAt = Date.now();
  try {
    const result = await provider.generate({
      prompt: STRUCTURED_CHECK_PROMPT,
      temperature: 0,
      maxTokens: provider.id === "openrouter" ? 1024 : 256,
      timeoutMs: 15_000
    });
    const latencyMs = Date.now() - startedAt;

    if (!result.ok) {
      const failure = classifyFailure(result.failure);
      return {
        ...base,
        reachable: false,
        success: false,
        latencyMs,
        httpStatus: result.failure.status ?? null,
        failureType: failure.type,
        error: failure.error
      };
    }

    let structured = false;
    try {
      const parsed = JSON.parse(result.content.trim()) as { ok?: unknown };
      structured = parsed.ok === true;
    } catch {
      structured = false;
    }

    return structured
      ? {
          ...base,
          reachable: true,
          success: true,
          latencyMs,
          httpStatus: 200,
          failureType: "successful_generation",
          error: null
        }
      : {
          ...base,
          reachable: true,
          success: false,
          latencyMs,
          httpStatus: 200,
          failureType: "malformed_response",
          error: "provider returned nonconforming structured output"
        };
  } catch {
    return {
      ...base,
      reachable: false,
      success: false,
      latencyMs: Date.now() - startedAt,
      httpStatus: null,
      failureType: "unexpected_failure",
      error: "provider check failed before a normalized response"
    };
  }
}

export async function runProviderChecks(
  writeLine: (line: string) => void = console.log
): Promise<ProviderCheckReport[]> {
  const reports: ProviderCheckReport[] = [];
  for (const provider of getAllProviders()) {
    const report = await checkProvider(provider);
    reports.push(report);
    writeLine(JSON.stringify(report));
  }
  return reports;
}
