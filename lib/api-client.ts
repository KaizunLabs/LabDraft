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
