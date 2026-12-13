export function hasSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  const url = new URL(request.url);
  // Next can construct the route URL from its listen address. The Host header
  // still carries the hostname and port the browser actually requested.
  return origin === (host ? `${url.protocol}//${host}` : url.origin);
}
