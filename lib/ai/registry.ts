import {
  PROVIDERS,
  TASK_ROUTING,
  isApprovedFreeProductionModel,
  rejectedModelOverrideEnvVar,
  type ProviderId,
  type TaskType
} from "@/lib/ai/config";
import { getHealth, isHealthy } from "@/lib/ai/health";
// Bootstrap: importing the provider barrel runs each module's
// self-registration side effect. Doing it here — rather than leaving it to
// whichever consumer happens to import first — means simply reaching the
// registry is enough to guarantee it is populated.
import "@/lib/ai/providers";
import { allRegisteredProviders, lookupProvider } from "@/lib/ai/registry-store";
import type { AiProvider, ProviderMetadata } from "@/lib/ai/types";

/**
 * Provider lookup and routing.
 *
 * Providers self-register (see registry-store.ts for why the store is a
 * separate leaf module). Nothing here knows any provider by name: adding a
 * backend means creating its file, adding a config entry, and listing it in
 * providers/index.ts — this file never changes.
 */

export { registerProvider, resetRegistry } from "@/lib/ai/registry-store";

export function getProvider(id: ProviderId): AiProvider | undefined {
  return lookupProvider(id);
}

export function getAllProviders(): AiProvider[] {
  return allRegisteredProviders();
}

export function registeredProviderIds(): ProviderId[] {
  return allRegisteredProviders().map((p) => p.id);
}

/** Providers that have an API key. Unconfigured backends are invisible to
 *  routing — never called, never failed over to. */
export function getConfiguredProviders(): AiProvider[] {
  return allRegisteredProviders().filter((p) => PROVIDERS[p.id].productionEnabled && p.isConfigured());
}

/**
 * The ordered failover chain for a task.
 *
 * Filters to providers that are BOTH configured and not in a health
 * cooldown. If every candidate is cooling, the chain is intentionally empty:
 * free-tier exhaustion is a normal capacity condition and must not trigger
 * repeated calls or an unapproved emergency fallback. Expired cooldowns are
 * cleared by isHealthy(), so recovery remains automatic.
 */
export function resolveChain(task: TaskType = "default"): AiProvider[] {
  const order = TASK_ROUTING[task] ?? TASK_ROUTING.default;

  const configured = order
    .map((id) => lookupProvider(id))
    .filter((p): p is AiProvider => p !== undefined && p.isConfigured());

  return configured.filter((p) => isHealthy(p.id));
}

/** Registry-facing snapshot: static config joined with live health. Contains
 *  no secrets and is safe to log or expose on a diagnostics endpoint. */
export function getProviderMetadata(): ProviderMetadata[] {
  return allRegisteredProviders().map((provider) => {
    const config = PROVIDERS[provider.id];
    return {
      id: provider.id,
      displayName: provider.displayName,
      priority: provider.priority,
      enabled: provider.isConfigured(),
      productionEnabled: config.productionEnabled,
      freeProductionApproved: isApprovedFreeProductionModel(provider.id, provider.model),
      rejectedModelOverrideEnvVar: rejectedModelOverrideEnvVar(provider.id),
      healthy: getHealth(provider.id).healthy,
      supportsJSON: provider.supportsJSON(),
      supportsStreaming: provider.supportsStreaming(),
      supportsImages: provider.supportsImages(),
      maxTokens: config.maxTokens,
      recommendedTasks: config.recommendedTasks,
      defaultModel: provider.model
    };
  });
}
