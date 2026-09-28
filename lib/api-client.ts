/**
 * Client-side fetch response reader. Checks status and Content-Type before
 * ever attempting to parse JSON, so a platform-level failure — a killed
 * serverless function, a proxy error page, a plain-text 502 — surfaces as
 * an actual error message instead of a JSON parse exception that replaces
 * it (e.g. `Unexpected token '<', "An error o"... is not valid JSON`).
 *
 * No Node-only imports here: this runs in the browser, unlike lib/api-security.ts.
 */

export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: string; status: number };

const STATUS_FALLBACK_MESSAGES: Record<number, string> = {
  400: "Invalid request. Please check your input and try again.",
  404: "Not found.",
  413: "That upload is too large.",
  415: "That file type isn't supported.",
  422: "Could not process that input.",
  429: "Too many requests. Please wait and try again.",
  500: "Something went wrong. Please try again.",
  502: "Something went wrong. Please try again.",
  503: "Service is at capacity right now. Please try again shortly.",
  504: "Request timed out. Please try again."
};

function fallbackMessage(status: number): string {
  return STATUS_FALLBACK_MESSAGES[status] ?? `Request failed (${status}). Please try again.`;
}

/**
 * Reads a fetch Response the safe way. Always resolves — never throws a
 * JSON SyntaxError up to the caller — so callers can uniformly do
 * `const result = await readApiResponse<T>(res); if (!result.ok) throw new Error(result.error);`
 * and trust that `result.error` is the real server-provided message whenever
 * the server actually sent JSON, or an accurate fallback when it didn't
 * (HTML error page, empty body, non-JSON proxy response, etc).
 *
 * `fallbackError`, when given, is used in place of the generic status-derived
 * message for that last case — the server sent nothing usable — so a call
 * site can keep a more specific default ("Failed to parse file.") for the
 * one situation where there's no real server message to prefer it over.
 */
export async function readApiResponse<T = unknown>(
  res: Response,
  fallbackError?: string
): Promise<ApiResult<T>> {
  const contentType = res.headers.get("content-type") ?? "";
  const isJson = contentType.includes("application/json");

  if (!res.ok) {
    if (isJson) {
      try {
        const body = (await res.json()) as { error?: string };
        return {
          ok: false,
          error: body?.error || fallbackError || fallbackMessage(res.status),
          status: res.status
        };
      } catch {
        // Content-Type claimed JSON but the body wasn't — fall through.
      }
    }
    return { ok: false, error: fallbackError || fallbackMessage(res.status), status: res.status };
  }

  if (!isJson) {
    return {
      ok: false,
      error: "Unexpected response from server. Please try again.",
      status: res.status
    };
  }

  try {
    return { ok: true, data: (await res.json()) as T };
  } catch {
    return {
      ok: false,
      error: "Received an invalid response from the server. Please try again.",
      status: res.status
    };
  }
}

/** Safety-net timeout for a generation request, layered on top of the
 *  server's own R1 deadline (~55s): if the server responds within its
 *  budget it already returns a clean, readable 504 through readApiResponse
 *  above — this only fires for the rarer case where a response never
 *  arrives at all (a hung proxy, a dropped connection), so the UI doesn't
 *  spin forever. */
export const CLIENT_FETCH_TIMEOUT_MS = 60_000;

/** Only the AI-capacity 503 carries this header. A bounded delay lets bulk
 * jobs wait for free-tier recovery without looping on generic server errors. */
export function capacityRetryDelayMs(response: Response): number | null {
  if (response.status !== 503) return null;
  const raw = response.headers.get("retry-after");
  if (!raw || !/^\d+$/.test(raw.trim())) return null;
  const seconds = Number(raw);
  // A long daily-quota reset is not a useful automatic retry for one open
  // browser job. Leave that failure visible so the user can return later.
  if (!Number.isSafeInteger(seconds) || seconds < 1 || seconds > 90) return null;
  // The server also suppresses identical requests inside a three-second
  // window. A near-expired cooldown must wait past that window as well.
  return Math.max(seconds * 1000, 4_000);
}

/**
 * Turns a fetch()/AbortController-site catch(e) into a friendly, specific
 * message instead of surfacing a raw browser error string. Fetch throws a
 * bare `TypeError` for network-level failures (offline, DNS, CORS) whose
 * `.message` ("Failed to fetch") is not something to show a user directly;
 * an aborted request (our own client-side timeout, or a caller-supplied
 * AbortController) throws a `DOMException` named "AbortError". Anything else
 * is assumed to already carry a usable message — typically one already
 * produced by readApiResponse above.
 */
export function friendlyFetchErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof DOMException && err.name === "AbortError") {
    return "Request timed out. Please try again.";
  }
  if (err instanceof TypeError) {
    return "Network error. Please check your internet connection and try again.";
  }
  return err instanceof Error ? err.message : fallback;
}

/** Same fixed backoff schedule the bulk generation hooks already use for a
 *  429 mid-run (10s, then 20s) — reused here so a single-practical
 *  generation gets the identical retry behavior instead of failing outright
 *  on a transient rate limit the way it did before. */
const RATE_LIMIT_BACKOFFS_MS = [10_000, 20_000];

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(t);
        reject(new DOMException("Aborted", "AbortError"));
      },
      { once: true }
    );
  });
}

/**
 * Wraps a single POST call with the app's standard 429 retry policy: on a
 * rate-limit response, wait out `RATE_LIMIT_BACKOFFS_MS` and try again (same
 * schedule bulk generation already relies on), up to that many extra
 * attempts, before giving up and returning the 429 response as-is for the
 * caller's normal error handling.
 *
 * `signal` should be an abortable one (e.g. from AbortController) so a
 * component unmounting or a user cancelling mid-backoff doesn't leave an
 * orphaned timer waiting to fire a request nobody wants anymore.
 */
export async function postWithRateLimitRetry(
  url: string,
  body: unknown,
  signal: AbortSignal
): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal
    });
    if (res.status === 429 && attempt < RATE_LIMIT_BACKOFFS_MS.length) {
      await sleep(RATE_LIMIT_BACKOFFS_MS[attempt], signal);
      continue;
    }
    return res;
  }
}
