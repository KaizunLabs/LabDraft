import type { ProviderId } from "@/lib/ai/config";
import type { AiProvider } from "@/lib/ai/types";

/**
 * The bare registration store.
 *
 * Split out from lib/ai/registry.ts to break what would otherwise be an
 * import cycle: providers must import `registerProvider`, and the registry
 * must import the providers to guarantee they have registered. Putting the
 * mutable store in this leaf module — which imports nothing but types —
 * lets both sides depend on it without depending on each other:
 *
 *     providers/*.ts ──> registry-store.ts <── registry.ts ──> providers/index.ts
 *
 * The alternative (registry owning both) made correctness depend on import
 * order: any consumer that reached the registry without having first pulled
 * in the providers would silently observe an empty registry.
 */

const REGISTRY = new Map<ProviderId, AiProvider>();

/** Called by each provider module at import time. Idempotent — re-registering
 *  an id replaces the entry, so a hot-reloaded module in dev cannot duplicate. */
export function registerProvider(provider: AiProvider): void {
  REGISTRY.set(provider.id, provider);
}

export function lookupProvider(id: ProviderId): AiProvider | undefined {
  return REGISTRY.get(id);
}

/** Every registered provider, ordered by configured priority. */
export function allRegisteredProviders(): AiProvider[] {
  return [...REGISTRY.values()].sort((a, b) => a.priority - b.priority);
}

/** Test seam — clears registrations so a suite can register fakes. */
export function resetRegistry(): void {
  REGISTRY.clear();
}
