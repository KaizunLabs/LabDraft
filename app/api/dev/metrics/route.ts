import { PROVIDERS, PROVIDER_PRIORITY, TIMEOUT_CONFIG } from "@/lib/ai/config";
import { describeChain, getPoolStatus } from "@/lib/ai/gateway";
import { snapshotMetrics } from "@/lib/ai/metrics";
import { apiJson, jsonError } from "@/lib/api-security";
import { isAuthorizedDevRequest } from "@/lib/dev-auth";

/**
 * Read-only telemetry for the developer dashboard (/dev).
 *
 * Gated by `lib/dev-auth.ts`: without `DEV_DASHBOARD_TOKEN` configured this
 * route answers 404 exactly like an unknown path, and a wrong token gets the
 * same 404 — probing cannot confirm the endpoint exists.
 *
 * What it will never return, by construction rather than by filtering: this
 * route reads only from the gateway's pool status, the health tracker and
 * the metrics observer, none of which ever hold a prompt, a completion or an
 * API key. `PROVIDERS[].apiKeyEnvVar` is the *name* of an environment
 * variable, never its value (see lib/ai/config.ts).
 */
export const dynamic = "force-dynamic";

export async function GET(req: Request): Promise<Response> {
  if (!isAuthorizedDevRequest(req)) {
    return jsonError("Not found", 404);
  }

  const pool = getPoolStatus();
  const metrics = snapshotMetrics();

  return apiJson({
    now: Date.now(),
    /** In-memory counters live per serverless instance, so a multi-instance
     *  deployment shows one instance's view. Surfaced so the dashboard can
     *  say so rather than implying a fleet-wide total. */
    scope: "instance",
    pool,
    metrics,
    routing: {
      order: PROVIDER_PRIORITY,
      defaultChain: describeChain(),
      providerAttemptMs: TIMEOUT_CONFIG.providerAttemptMs,
      providers: PROVIDER_PRIORITY.map((id) => ({
        id,
        displayName: PROVIDERS[id].displayName,
        model: PROVIDERS[id].model(),
        attemptTimeoutMs: PROVIDERS[id].attemptTimeoutMs ?? TIMEOUT_CONFIG.providerAttemptMs
      }))
    }
  });
}
