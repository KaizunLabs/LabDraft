import nextEnv from "@next/env";
import { assessLaunchReadiness, nativeRedisUrl, redisRestCredentials, type LaunchCheck } from "../lib/launch-readiness";
import { createNativeRedis } from "../lib/native-redis";

nextEnv.loadEnvConfig(process.cwd(), process.env.NODE_ENV !== "production");

const checks = assessLaunchReadiness(process.env);
const redis = redisRestCredentials(process.env);
const redisUrl = redis ? null : nativeRedisUrl(process.env);

if (redis) {
  let reachable = false;
  try {
    const response = await fetch(`${redis.url}/pipeline`, {
      method: "POST",
      headers: { Authorization: `Bearer ${redis.token}`, "Content-Type": "application/json" },
      body: JSON.stringify([["PING"]]),
      signal: AbortSignal.timeout(3000)
    });
    if (response.ok) {
      const result: unknown = await response.json();
      reachable = Array.isArray(result) && result[0]?.result === "PONG";
    }
  } catch {
    // Never print errors: a network exception may contain a credential-bearing URL.
  }
  checks.push({
    name: "Shared store probe",
    status: reachable ? "pass" : "blocker",
    detail: reachable ? "Read-only PING succeeded" : "Read-only PING failed; inspect Redis configuration"
  });
}
if (redisUrl) {
  const client = createNativeRedis(redisUrl);
  let reachable = false;
  try {
    await client.connect();
    reachable = await client.ping() === "PONG";
  } catch {
    // Keep connection credentials out of diagnostics.
  } finally {
    client.disconnect();
  }
  checks.push({
    name: "Shared store probe",
    status: reachable ? "pass" : "blocker",
    detail: reachable ? "Read-only PING succeeded" : "Read-only PING failed; inspect Redis configuration"
  });
}

const label: Record<LaunchCheck["status"], string> = {
  pass: "PASS",
  blocker: "BLOCKER",
  review: "REVIEW"
};
console.log("LabDraft high-traffic launch check (configuration and read-only Redis probe)");
for (const check of checks) {
  console.log(`[${label[check.status]}] ${check.name}: ${check.detail}`);
}
console.log("Capacity is unverified until provider quotas and a representative staging load test are measured.");
if (checks.some((check) => check.status === "blocker")) process.exitCode = 1;
