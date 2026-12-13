import { apiJson, checkDuplicateRequest, checkRateLimit, getClientIp, readJsonBody } from "@/lib/api-security";
import { apiError, guard, guardResponse } from "@/lib/auth/guard";
import { openLivePaddleCheckout } from "@/lib/paddle-live-checkout";
import { billingCheckoutConfig, canStartPaddleCheckout, createSandboxCheckout, hasUnclosedLiveSubscription, paddleLiveMode, readAccountPdfPlan } from "@/lib/paddle-sandbox";
import { isPaidPdfPlan } from "@/lib/pdf-plans";
import { hasSameOrigin } from "@/lib/request-origin";

export async function POST(request: Request) {
  const config = billingCheckoutConfig();
  if (!config) return apiError("Checkout is unavailable.", 404, "not_found");
  if (!hasSameOrigin(request)) return apiError("Invalid checkout origin.", 403, "invalid_origin");
  const rate = await checkRateLimit(`billing-checkout:${getClientIp(request)}`, false);
  if (!rate.ok) return apiError(rate.error, rate.status, "checkout_rate_limit");

  const auth = await guard(request, { requireAuth: true });
  if (!auth.ok) return guardResponse(auth);
  const userId = auth.viewer.userId!;
  if (!canStartPaddleCheckout(userId)) return apiError("Checkout is unavailable.", 404, "not_found");
  const body = await readJsonBody(request);
  if (!body.ok) return apiError(body.error, body.status, "invalid_body");
  const input = body.data as { plan?: unknown; country?: unknown } | null;
  const plan = input?.plan;
  const country = input?.country;
  if (!isPaidPdfPlan(plan) || (country !== undefined && (typeof country !== "string" || !/^[A-Z]{2}$/.test(country)))) {
    return apiError("Choose a valid plan and checkout country.", 400, "invalid_checkout");
  }
  const duplicate = await checkDuplicateRequest(`billing-checkout:${userId}`, "checkout", false);
  if (!duplicate.ok) return apiError(duplicate.error, duplicate.status, "checkout_rate_limit");
  try {
    const current = await readAccountPdfPlan(userId);
    if (!current) return apiError("Could not check your current plan. Please try again.", 503, "billing_unavailable");
    if (current !== "free" || (paddleLiveMode() && await hasUnclosedLiveSubscription(userId))) {
      return apiError("Manage your existing subscription in Plan and billing.", 409, "already_subscribed");
    }
  } catch {
    return apiError("Could not check your current plan. Please try again.", 503, "billing_unavailable");
  }
  try {
    if (paddleLiveMode()) {
      const checkout = await openLivePaddleCheckout(config, plan, userId);
      if (checkout.state === "ready") return apiJson({ url: checkout.url.href });
      return apiError("Another checkout is open or still processing. Check Plan and billing before trying again.", 409, "checkout_pending");
    }
    const checkout = await createSandboxCheckout(config, plan, userId, country);
    return apiJson({ url: checkout.href });
  } catch {
    return apiError("Checkout could not start. Please try again.", 502, "checkout_unavailable");
  }
}
