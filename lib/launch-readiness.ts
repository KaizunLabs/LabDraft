export type LaunchCheck = {
  name: string;
  status: "pass" | "blocker" | "review";
  detail: string;
};

export function nativeRedisUrl(env: Record<string, string | undefined>) {
  const url = URL.parse(env.REDIS_URL?.trim() ?? "");
  return url?.hostname && (url.protocol === "redis:" || url.protocol === "rediss:") ? url.href : null;
}

export function redisRestCredentials(env: Record<string, string | undefined>) {
  const upstashUrl = env.UPSTASH_REDIS_REST_URL?.trim();
  const upstashToken = env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (upstashUrl && upstashToken) return { url: upstashUrl.replace(/\/+$/, ""), token: upstashToken };
  const kvUrl = env.KV_REST_API_URL?.trim();
  const kvToken = env.KV_REST_API_TOKEN?.trim();
  return kvUrl && kvToken ? { url: kvUrl.replace(/\/+$/, ""), token: kvToken } : null;
}

/** Configuration checks only. Network reachability is checked by the CLI. */
export function assessLaunchReadiness(env: Record<string, string | undefined>): LaunchCheck[] {
  const redis = redisRestCredentials(env) ?? nativeRedisUrl(env);
  const providerCount = [env.GROQ_API_KEY, env.GEMINI_API_KEY, env.OPENROUTER_API_KEY]
    .filter(Boolean).length;
  const dailyBudget = Number(env.AI_DAILY_REQUEST_BUDGET ?? 2000);

  return [
    {
      name: "Shared AI limits",
      status: redis ? "pass" : "blocker",
      detail: redis ? "Redis connection configured" : "Configure a Redis REST endpoint or REDIS_URL"
    },
    {
      name: "Outage behavior",
      status: env.AI_REQUIRE_DISTRIBUTED_LIMITS === "true" ? "pass" : "blocker",
      detail: env.AI_REQUIRE_DISTRIBUTED_LIMITS === "true"
        ? "AI requests reject when shared limits are unavailable"
        : "Set AI_REQUIRE_DISTRIBUTED_LIMITS=true after connecting Redis"
    },
    {
      name: "Guest identity",
      status: (env.DEVICE_ID_SECRET?.length ?? 0) >= 32 ? "pass" : "review",
      detail: (env.DEVICE_ID_SECRET?.length ?? 0) >= 32
        ? "Signed device IDs configured"
        : "Set a server-only DEVICE_ID_SECRET of at least 32 characters to reduce shared-IP quota collisions"
    },
    {
      name: "Account persistence",
      status: env.NEXT_PUBLIC_SUPABASE_URL && env.NEXT_PUBLIC_SUPABASE_ANON_KEY && env.SUPABASE_SERVICE_ROLE_KEY
        ? "pass" : "review",
      detail: env.NEXT_PUBLIC_SUPABASE_URL && env.NEXT_PUBLIC_SUPABASE_ANON_KEY && env.SUPABASE_SERVICE_ROLE_KEY
        ? "Auth and server-side usage credentials configured"
        : "Confirm Supabase Auth and server-only usage credentials before promoting account features"
    },
    {
      name: "AI provider failover",
      status: providerCount >= 2 ? "pass" : "blocker",
      detail: providerCount >= 2
        ? `${providerCount} production providers configured; run npm run ai:check to verify them`
        : "Configure at least two approved provider credentials"
    },
    {
      name: "Free-only routing",
      status: env.AI_ALLOW_PAID_MODELS === "true" ? "blocker" : "pass",
      detail: env.AI_ALLOW_PAID_MODELS === "true"
        ? "Disable paid-model overrides before a free-only launch"
        : "Paid-model overrides disabled"
    },
    {
      name: "Daily AI budget",
      status: Number.isSafeInteger(dailyBudget) && dailyBudget > 0 ? "review" : "blocker",
      detail: Number.isSafeInteger(dailyBudget) && dailyBudget > 0
        ? "Review the configured global request budget against traffic and provider quotas"
        : "Set AI_DAILY_REQUEST_BUDGET to a positive integer"
    },
    {
      name: "Advertising",
      status: "review",
      detail: "Select a provider and implement regional consent and policy updates before loading ad code"
    }
  ];
}
