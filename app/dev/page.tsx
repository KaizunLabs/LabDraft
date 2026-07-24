"use client";

import { useCallback, useEffect, useState } from "react";
import MainNavbar from "@/components/MainNavbar";
import { averageExportMs } from "@/lib/client-metrics";

/**
 * Developer dashboard — provider health, request metrics and a live request
 * feed for whoever operates this deployment.
 *
 * Not a user-facing page: it is unreachable unless `DEV_DASHBOARD_TOKEN` is
 * configured server-side, and the API answers 404 for anything else (see
 * lib/dev-auth.ts). The token is held in `sessionStorage` — cleared when the
 * tab closes — and sent as a header, never a query string.
 *
 * The data it renders can contain no prompts and no keys: the API composes
 * its response purely from the gateway pool status and the metrics observer,
 * neither of which ever holds either.
 */

const TOKEN_KEY = "labdraft_dev_token";
const REFRESH_MS = 10_000;

type ProviderPool = {
  id: string;
  displayName: string;
  enabled: boolean;
  status: "healthy" | "cooling";
  defaultModel: string;
  cooldownUntil: number | null;
  successCount: number;
  failureCount: number;
  lastFailureKind: string | null;
  lastLatencyMs: number | null;
};

type ProviderMetric = {
  id: string;
  requests: number;
  successes: number;
  failures: number;
  successRate: number | null;
  failureRate: number | null;
  averageLatencyMs: number | null;
  lastRequestAt: number | null;
  lastError: { kind: string; message: string; at: number } | null;
  usageShare: number;
};

type RecentAttempt = {
  requestId: string;
  task: string;
  providerId: string;
  model: string;
  latencyMs: number;
  status: "ok" | "error";
  fallbackCount: number;
  attempt: number;
  failureKind?: string;
  at: number;
};

type DashboardData = {
  now: number;
  scope: string;
  pool: { providers: ProviderPool[]; soonestRecoveryMs: number | null; order: string[] };
  metrics: {
    startedAt: number;
    today: {
      day: string;
      requests: number;
      tokens: number;
      fallbacks: number;
      retries: number;
      errors: number;
      averageGenerationMs: number | null;
    };
    providers: ProviderMetric[];
    recent: RecentAttempt[];
  };
  routing: {
    order: string[];
    defaultChain: string[];
    providers: { id: string; displayName: string; model: string; attemptTimeoutMs: number }[];
  };
};

function ms(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return value >= 1000 ? `${(value / 1000).toFixed(1)}s` : `${Math.round(value)}ms`;
}

function percent(value: number | null): string {
  return value === null ? "—" : `${Math.round(value * 100)}%`;
}

function clockTime(at: number | null): string {
  if (!at) return "—";
  return new Date(at).toLocaleTimeString();
}

function Tile({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="panel-ld p-4">
      <p className="tag-label">{label}</p>
      <p className="mt-1.5 font-display text-2xl font-bold tracking-[-0.02em] text-ld-text">{value}</p>
      {hint ? <p className="mt-1 text-xs text-ld-text2">{hint}</p> : null}
    </div>
  );
}

function StatusPill({ provider }: { provider: ProviderPool }) {
  const label = !provider.enabled ? "Not configured" : provider.status === "cooling" ? "Cooling" : "Healthy";
  const tone = !provider.enabled
    ? "border-ld-border text-ld-muted"
    : provider.status === "cooling"
      ? "border-ld-accent/50 text-ld-accent"
      : "border-ld-border-focus text-ld-text2";
  return (
    <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${tone}`}>{label}</span>
  );
}

function TokenGate({ onSubmit, error }: { onSubmit: (token: string) => void; error: string | null }) {
  const [value, setValue] = useState("");
  return (
    <div className="mx-auto mt-16 max-w-md">
      <div className="card-ld card-ld-static p-6">
        <p className="section-kicker">— DEVELOPER</p>
        <h1 className="mt-1 text-xl font-bold tracking-[-0.02em] text-ld-text">Dashboard access</h1>
        <p className="mt-2 text-sm leading-relaxed text-ld-text2">
          Enter the dashboard token for this deployment. It is kept for this tab only and sent as a
          request header.
        </p>
        <form
          className="mt-5"
          onSubmit={(e) => {
            e.preventDefault();
            if (value.trim()) onSubmit(value.trim());
          }}
        >
          <input
            type="password"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            className="input-ld"
            placeholder="Dashboard token"
            autoComplete="off"
            aria-label="Dashboard token"
          />
          {error ? <p className="mt-2 text-xs text-ld-accent">{error}</p> : null}
          <button type="submit" className="btn-ld-primary mt-4 w-full">
            Open dashboard
          </button>
        </form>
      </div>
    </div>
  );
}

export default function DevDashboardPage() {
  const [token, setToken] = useState<string | null>(null);
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [live, setLive] = useState(true);
  const [avgPdfMs, setAvgPdfMs] = useState<number | null>(null);

  useEffect(() => {
    setToken(sessionStorage.getItem(TOKEN_KEY));
    setAvgPdfMs(averageExportMs("pdf"));
  }, []);

  const load = useCallback(
    async (activeToken: string) => {
      setLoading(true);
      try {
        const res = await fetch("/api/dev/metrics", {
          headers: { "x-labdraft-dev-token": activeToken },
          cache: "no-store"
        });
        if (!res.ok) {
          setData(null);
          setError("That token was rejected, or the dashboard is not enabled on this deployment.");
          return;
        }
        setData((await res.json()) as DashboardData);
        setError(null);
      } catch {
        setError("Could not reach the metrics endpoint.");
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    if (!token) return;
    void load(token);
  }, [token, load]);

  useEffect(() => {
    if (!token || !live) return;
    const timer = setInterval(() => void load(token), REFRESH_MS);
    return () => clearInterval(timer);
  }, [token, live, load]);

  function submitToken(next: string) {
    sessionStorage.setItem(TOKEN_KEY, next);
    setToken(next);
  }

  function signOut() {
    sessionStorage.removeItem(TOKEN_KEY);
    setToken(null);
    setData(null);
    setError(null);
  }

  if (!token || (!data && error)) {
    return (
      <main className="page-fade-in relative min-h-screen bg-ld-bg text-ld-text">
        <MainNavbar />
        <TokenGate onSubmit={submitToken} error={error} />
      </main>
    );
  }

  const today = data?.metrics.today;
  const poolById = new Map((data?.pool.providers ?? []).map((p) => [p.id, p]));

  return (
    <main className="page-fade-in relative min-h-screen bg-ld-bg text-ld-text">
      <MainNavbar />

      <div className="mx-auto max-w-6xl px-6 py-10">
        <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="section-kicker">— DEVELOPER</p>
            <h1 className="text-[clamp(1.75rem,3vw,2.5rem)] font-bold tracking-[-0.02em] text-ld-text">
              Provider &amp; request dashboard
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ld-text2">
              Counters are in-memory and scoped to the serverless instance that served this request —
              they reset on a cold start and do not aggregate across instances.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <label className="flex items-center gap-2 text-sm text-ld-text2">
              <input
                type="checkbox"
                checked={live}
                onChange={(e) => setLive(e.target.checked)}
                className="h-4 w-4 accent-[rgb(var(--ld-accent))]"
              />
              Auto-refresh
            </label>
            <button
              type="button"
              onClick={() => token && void load(token)}
              className="btn-ld-ghost"
              disabled={loading}
            >
              {loading ? "Refreshing…" : "Refresh"}
            </button>
            <button type="button" onClick={signOut} className="text-sm text-ld-text2 hover:text-ld-text">
              Sign out
            </button>
          </div>
        </header>

        <section className="mt-8">
          <h2 className="tag-label mb-3">Provider health</h2>
          <div className="grid gap-4 md:grid-cols-2">
            {(data?.metrics.providers ?? []).map((metric) => {
              const pool = poolById.get(metric.id);
              const cooldownLeft =
                pool?.cooldownUntil && data ? Math.max(0, pool.cooldownUntil - data.now) : null;
              return (
                <article key={metric.id} className="card-ld card-ld-static p-5">
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="text-base font-bold text-ld-text">{pool?.displayName ?? metric.id}</h3>
                    {pool ? <StatusPill provider={pool} /> : null}
                  </div>
                  <p className="mt-1 truncate font-mono text-xs text-ld-text2">
                    {pool?.defaultModel ?? "—"}
                  </p>
                  <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                    <dt className="text-ld-text2">Latency (avg)</dt>
                    <dd className="text-right font-medium">{ms(metric.averageLatencyMs)}</dd>
                    <dt className="text-ld-text2">Latency (last)</dt>
                    <dd className="text-right font-medium">{ms(pool?.lastLatencyMs ?? null)}</dd>
                    <dt className="text-ld-text2">Success rate</dt>
                    <dd className="text-right font-medium">{percent(metric.successRate)}</dd>
                    <dt className="text-ld-text2">Failure rate</dt>
                    <dd className="text-right font-medium">{percent(metric.failureRate)}</dd>
                    <dt className="text-ld-text2">Requests</dt>
                    <dd className="text-right font-medium">{metric.requests}</dd>
                    <dt className="text-ld-text2">Cooldown</dt>
                    <dd className="text-right font-medium">
                      {cooldownLeft && cooldownLeft > 0 ? `${Math.ceil(cooldownLeft / 1000)}s` : "—"}
                    </dd>
                    <dt className="text-ld-text2">Last request</dt>
                    <dd className="text-right font-medium">{clockTime(metric.lastRequestAt)}</dd>
                  </dl>
                  <p className="mt-3 border-t border-ld-border pt-3 text-xs leading-relaxed text-ld-text2">
                    <span className="font-semibold text-ld-text">Last error:</span>{" "}
                    {metric.lastError
                      ? `${metric.lastError.kind} — ${metric.lastError.message || "no message"} (${clockTime(metric.lastError.at)})`
                      : "none"}
                  </p>
                </article>
              );
            })}
          </div>
        </section>

        <section className="mt-10">
          <h2 className="tag-label mb-3">Request metrics — today ({today?.day ?? "—"})</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Tile label="Requests" value={String(today?.requests ?? 0)} hint="Provider calls, incl. failover" />
            <Tile label="Tokens" value={(today?.tokens ?? 0).toLocaleString()} hint="Reported, else estimated" />
            <Tile label="Fallbacks" value={String(today?.fallbacks ?? 0)} hint="Calls served by a fallback" />
            <Tile label="Retries" value={String(today?.retries ?? 0)} hint="Attempts beyond the first" />
            <Tile label="Avg generation" value={ms(today?.averageGenerationMs ?? null)} hint="Successful calls" />
            <Tile label="Avg PDF build" value={ms(avgPdfMs)} hint="This browser — exports run client-side" />
          </div>
        </section>

        <section className="mt-10">
          <h2 className="tag-label mb-3">Provider usage distribution</h2>
          <div className="panel-ld space-y-3 p-5">
            {(data?.metrics.providers ?? []).map((metric) => (
              <div key={metric.id}>
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium text-ld-text">{poolById.get(metric.id)?.displayName ?? metric.id}</span>
                  <span className="text-ld-text2">
                    {Math.round(metric.usageShare * 100)}% · {metric.successes} ok
                  </span>
                </div>
                <div className="progress-thin-track mt-1.5">
                  <div className="progress-thin-fill" style={{ width: `${Math.round(metric.usageShare * 100)}%` }} />
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="mt-10">
          <h2 className="tag-label mb-3">Live requests</h2>
          <div className="panel-ld overflow-x-auto p-0">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="border-b border-ld-border text-xs uppercase tracking-[0.08em] text-ld-muted">
                <tr>
                  <th className="px-4 py-3 font-semibold">Request</th>
                  <th className="px-4 py-3 font-semibold">Task</th>
                  <th className="px-4 py-3 font-semibold">Provider</th>
                  <th className="px-4 py-3 font-semibold">Model</th>
                  <th className="px-4 py-3 text-right font-semibold">Latency</th>
                  <th className="px-4 py-3 text-right font-semibold">Fallback</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">At</th>
                </tr>
              </thead>
              <tbody>
                {(data?.metrics.recent ?? []).map((row, i) => (
                  <tr key={`${row.requestId}-${row.at}-${i}`} className="border-b border-ld-border/60 last:border-0">
                    <td className="px-4 py-2.5 font-mono text-xs">{row.requestId}</td>
                    <td className="px-4 py-2.5 text-ld-text2">{row.task}</td>
                    <td className="px-4 py-2.5">{row.providerId}</td>
                    <td className="max-w-[220px] truncate px-4 py-2.5 font-mono text-xs text-ld-text2">
                      {row.model}
                    </td>
                    <td className="px-4 py-2.5 text-right">{ms(row.latencyMs)}</td>
                    <td className="px-4 py-2.5 text-right">{row.fallbackCount}</td>
                    <td className="px-4 py-2.5">
                      {row.status === "ok" ? (
                        <span className="text-ld-text2">ok</span>
                      ) : (
                        <span className="font-medium text-ld-accent">{row.failureKind ?? "error"}</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-ld-text2">{clockTime(row.at)}</td>
                  </tr>
                ))}
                {(data?.metrics.recent ?? []).length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-10 text-center text-sm text-ld-text2">
                      No requests recorded on this instance yet.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-ld-text2">
            Prompts and completions are never recorded, and no API key or key-shaped string can appear here —
            provider error text is redacted before it is stored.
          </p>
        </section>
      </div>
    </main>
  );
}
