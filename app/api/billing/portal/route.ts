import { apiJson, checkRateLimit, getClientIp } from "@/lib/api-security";
import { apiError, guard, guardResponse } from "@/lib/auth/guard";
import { billingPortalConfig, createSandboxPortalSession, paddleLiveMode, readSandboxSubscription } from "@/lib/paddle-sandbox";
import { hasSameOrigin } from "@/lib/request-origin";

export async function POST(request: Request) {
  const config = billingPortalConfig();
  if (!config) return apiError("The billing portal is unavailable.", 404, "not_found");
  if (!hasSameOrigin(request)) return apiError("Invalid billing origin.", 403, "invalid_origin");
  const auth = await guard(request, { requireAuth: true });
  if (!auth.ok) return guardResponse(auth);
  const rate = await checkRateLimit(`billing-portal:${getClientIp(request)}`, false);
  if (!rate.ok) return apiError(rate.error, rate.status, "portal_rate_limit");
  try {
    const subscription = await readSandboxSubscription(auth.viewer.userId!);
    if (!subscription?.external_customer_id) return apiError("This account has no billing history.", 404, "not_found");
    const url = await createSandboxPortalSession(config.apiKey, subscription.external_customer_id, paddleLiveMode());
    return apiJson({ url: url.href });
  } catch {
    return apiError("Could not open the billing portal. Please try again.", 502, "portal_unavailable");
  }
}
