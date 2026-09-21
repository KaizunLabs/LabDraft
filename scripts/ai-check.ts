import nextEnv from "@next/env";

const { loadEnvConfig } = nextEnv;

// Loads .env.local using Next's own semantics. Values stay in process memory;
// this command prints only the sanitized report produced by lib/ai/check.ts.
loadEnvConfig(process.cwd(), process.env.NODE_ENV !== "production");

const { runProviderChecks } = await import("../lib/ai/check");

console.log("LabDraft AI provider check (manual, sanitized, one minimal structured request per configured provider)");
const reports = await runProviderChecks();

if (reports.some((report) => report.productionEnabled && !report.success)) {
  process.exitCode = 1;
}
