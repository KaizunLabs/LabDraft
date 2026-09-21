import {
  PROVIDERS,
  PROVIDER_IDS,
  isApprovedFreeProductionModel,
  rejectedModelOverrideEnvVar,
  type ProviderId
} from "@/lib/ai/config";
import { readApiKey } from "@/lib/ai/providers/base";

/**
 * Startup validation for AI environment configuration.
 *
 * Design rule: a missing key disables one provider, it never stops the
 * process. Before multi-provider support the app threw on boot without
 * GROQ_API_KEY, which took down static pages and the whole site for what is
 * really a partial-capability problem. Now the app always boots, unavailable
 * providers are simply excluded from routing, and the AI routes return their
 * normal, already-handled failure when nothing is available.
 *
 * Never logs a key value — only variable names and presence.
 */

export type ProviderEnvStatus = {
  id: ProviderId;
  displayName: string;
  apiKeyEnvVar: string;
  configured: boolean;
  productionEnabled: boolean;
  freeProductionApproved: boolean;
  rejectedModelOverrideEnvVar: string | null;
};

export type AiEnvReport = {
  providers: ProviderEnvStatus[];
  configuredCount: number;
  /** True when at least one provider can serve traffic. */
  usable: boolean;
  /** Env var names that are absent, for the warning line. */
  missing: string[];
};

export function inspectAiEnvironment(): AiEnvReport {
  const providers = PROVIDER_IDS.map((id) => ({
    id,
    displayName: PROVIDERS[id].displayName,
    apiKeyEnvVar: PROVIDERS[id].apiKeyEnvVar,
    configured: readApiKey(id) !== null,
    productionEnabled: PROVIDERS[id].productionEnabled,
    freeProductionApproved: isApprovedFreeProductionModel(id, PROVIDERS[id].model()),
    rejectedModelOverrideEnvVar: rejectedModelOverrideEnvVar(id)
  }));

  const configured = providers.filter((p) => p.configured && p.productionEnabled);
  return {
    providers,
    configuredCount: configured.length,
    usable: configured.length > 0,
    missing: providers.filter((p) => !p.configured).map((p) => p.apiKeyEnvVar)
  };
}

let reported = false;

/**
 * Logs a one-time startup summary of provider availability. Safe to call
 * more than once (Next may initialise several runtimes); only the first call
 * emits, so logs stay readable.
 */
export function validateAiEnvironment(): AiEnvReport {
  const report = inspectAiEnvironment();
  if (reported) return report;
  reported = true;

  const enabled = report.providers.filter((p) => p.configured && p.productionEnabled).map((p) => p.id);
  const disabled = report.providers.filter((p) => !p.configured && p.productionEnabled).map((p) => p.id);
  const diagnosticOnly = report.providers.filter((p) => p.configured && !p.productionEnabled).map((p) => p.id);
  const rejectedOverrides = report.providers
    .map((p) => p.rejectedModelOverrideEnvVar)
    .filter((name): name is string => name !== null);

  if (!report.usable) {
    // Loud, but not fatal: static pages and every non-AI feature still work,
    // and the AI routes already return a clean error for an unusable backend.
    console.error(
      `[LabDraft AI] No AI provider is configured (checked: ${report.missing.join(", ")}). ` +
        `AI features will be unavailable until at least one key is set.`
    );
    return report;
  }

  console.log(
    `[LabDraft AI] Production providers enabled: ${enabled.join(", ")} (failover order)` +
      (disabled.length > 0 ? ` | disabled (no key): ${disabled.join(", ")}` : "") +
      (diagnosticOnly.length > 0 ? ` | diagnostic-only: ${diagnosticOnly.join(", ")}` : "")
  );
  if (rejectedOverrides.length > 0) {
    console.warn(
      `[LabDraft AI] Ignored non-approved model override(s) while paid routing is disabled: ${rejectedOverrides.join(", ")}`
    );
  }
  return report;
}

/** Test seam — allows the one-time summary to be re-emitted. */
export function resetEnvReporting(): void {
  reported = false;
}
