import { PROVIDERS, TASK_ROUTING, type ProviderId, type TaskType } from "@/lib/ai/config";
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
  return allRegisteredProviders().filter((p) => p.isConfigured());
}

/**
 * The ordered failover chain for a task.
 *
 * Filters to providers that are BOTH configured and not in a health
 * cooldown. When every candidate is cooling down the chain would be empty and
 * the request would fail without even trying — so in that case cooldowns are
 * ignored and the configured chain is returned. A degraded attempt beats a
 * guaranteed failure, and it doubles as the probe that lets a recovered
 * provider close its breaker.
 */
export function resolveChain(task: TaskType = "default"): AiProvider[] {
  const order = TASK_ROUTING[task] ?? TASK_ROUTING.default;

  const configured = order
    .map((id) => lookupProvider(id))
    .filter((p): p is AiProvider => p !== undefined && p.isConfigured());

  const healthy = configured.filter((p) => isHealthy(p.id));
  return healthy.length > 0 ? healthy : configured;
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
