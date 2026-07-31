/**
 * Limits shared by the bulk generation server routes and the client UI.
 *
 * Split out of lib/api-security.ts so the browser can read the number without
 * importing that module — api-security pulls in lib/ai/client (the provider
 * gateway), which has no business in a client bundle.
 *
 * The value is still ENFORCED server-side only, in lib/api-security.ts and
 * both parse routes. The client imports it to display the limit, never to
 * decide anything: a client that lies about the count changes nothing.
 */
export const MAX_BULK_PRACTICALS = 20;
