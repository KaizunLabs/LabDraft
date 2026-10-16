# Traffic and Ads Readiness

The web tier can scale independently, but every AI generation consumes a limited provider request and holds a serverless function for up to 60 seconds. Do not advertise a numeric concurrent-user capacity until a staging test measures page latency, API latency, errors, provider quotas, Supabase connections, and Redis behavior with representative traffic. Do not load-test the free production AI keys or the production database.

## Before a traffic campaign

1. Link Upstash Redis or Vercel KV in the production deployment and configure the matching REST URL/token. Run `npm run launch:check` with the deployment's environment; it performs one read-only Redis PING and prints only sanitized status. A local pass cannot verify Vercel's separate environment.
2. Set `AI_REQUIRE_DISTRIBUTED_LIMITS=true` after the Redis probe succeeds. With this flag, AI requests receive a temporary 503 if distributed limits cannot be checked. Leave the flag unset for local development without Redis.
3. Configure a server-only `DEVICE_ID_SECRET` of at least 32 characters to distinguish guests sharing a network for daily allowances. IP burst/concurrency limits remain shared; monitor 429 rates before increasing them. Keep `SUPABASE_SERVICE_ROLE_KEY` server-only so signed-in usage accounting is durable.
4. Verify at least two approved free-tier provider credentials with `npm run ai:check`, then check actual quota and billing controls in each provider account. Keep `AI_ALLOW_PAID_MODELS=false`. Review `AI_DAILY_REQUEST_BUDGET` against expected traffic and the provider quotas.
5. Use a separate staging deployment with non-production credentials for a gradual load test. Include homepage reads, login, Library reads, short generation requests, and a bulk job. Record p50/p95 latency, 429/503/5xx, function duration/concurrency, Redis latency, provider error categories, and Supabase saturation. Increase traffic only while the measured error and cost budget remains acceptable.
6. Re-run dependency, type, unit, database, lint, build, and browser checks for each release. The automated launch check covers configuration and Redis reachability; it is not a load test or a security certification.

## Advertising boundary

No ad script, ad cookie, publisher ID, or ad slot is active. Once a provider and target regions are chosen, review its policy and regional consent requirements, update the Privacy Policy, implement the appropriate consent mechanism, add only the required origins to CSP, publish `ads.txt` if the provider requires it, and test layouts and performance with real ad creative. Keep ads out of the drafting workflow and never let an ad obscure export or account controls.
