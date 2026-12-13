import { apiJson, readJsonBody } from "@/lib/api-security";
import { apiError } from "@/lib/auth/guard";
import { billingEventConfig, paddleLiveMode, parseSandboxSubscriptionEvent, verifyPaddleSandboxSignature } from "@/lib/paddle-sandbox";
import { createAdminClient, isAdminClientConfigured } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  const config = billingEventConfig();
  if (!config) return apiError("Billing notifications are unavailable.", 404, "not_found");
  const live = paddleLiveMode();
  const signature = request.headers.get("paddle-signature");
  if (!signature) return apiError("Invalid Paddle signature.", 401, "invalid_signature");
  const body = await readJsonBody(request);
  if (!body.ok) return apiError(body.error, body.status, "invalid_body");
  if (!verifyPaddleSandboxSignature(body.text, signature, config.secret)) {
    return apiError("Invalid Paddle signature.", 401, "invalid_signature");
  }
  const subscription = parseSandboxSubscriptionEvent(body.data, config);
  if (!subscription) return apiJson({ received: true, result: "ignored" });
  if (!isAdminClientConfigured()) return apiError("Billing storage is unavailable.", 503, "billing_unavailable");
  try {
    const admin = createAdminClient();
    // The signed event can update a previously bound subscription after
    // webhook secret rotation. A new subscription still needs its checkout binding.
    const { data: known, error: lookupError } = await admin.from("subscriptions")
      .select("user_id,external_customer_id")
      .eq("provider", live ? "paddle_live" : "paddle_sandbox")
      .eq("external_subscription_id", subscription.p_subscription_id)
      .abortSignal(AbortSignal.timeout(2500))
      .maybeSingle();
    if (lookupError) return apiError("Billing storage is unavailable.", 503, "billing_unavailable");
    if (known && (known.external_customer_id !== subscription.p_customer_id ||
      (subscription.p_user_id && known.user_id !== subscription.p_user_id))) {
      return apiError("Subscription conflicts with account state.", 409, "billing_conflict");
    }
    const userId = known?.user_id ?? subscription.p_user_id;
    if (!userId) return apiJson({ received: true, result: "ignored" });
    const { data, error } = await admin.rpc(live ? "sync_paddle_live_subscription" : "sync_paddle_sandbox_subscription", {
      ...subscription, p_user_id: userId
    })
      .abortSignal(AbortSignal.timeout(3000));
    if (data === "conflict") return apiError("Subscription conflicts with account state.", 409, "billing_conflict");
    if (!error && (data === "applied" || data === "ignored")) return apiJson({ received: true, result: data });
  } catch {
    // Paddle will retry failed deliveries.
  }
  return apiError("Billing storage is unavailable.", 503, "billing_unavailable");
}
