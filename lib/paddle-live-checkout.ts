import { createSandboxCheckout, LIVE_API_ORIGIN, paddleCheckoutUrl, type billingCheckoutConfig } from "@/lib/paddle-sandbox";
import type { PaidPdfPlan } from "@/lib/pdf-plans";
import { createAdminClient } from "@/lib/supabase/admin";

type CheckoutConfig = NonNullable<ReturnType<typeof billingCheckoutConfig>>;
const pending = { state: "pending" } as const;

async function readTransaction(apiKey: string, id: string, cancel = false) {
  const response = await fetch(`${LIVE_API_ORIGIN}/transactions/${id}`, {
    method: cancel ? "PATCH" : "GET",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: cancel ? JSON.stringify({ status: "canceled" }) : undefined,
    signal: AbortSignal.timeout(5000),
    cache: "no-store",
    redirect: "error"
  });
  const { data } = response.ok ? await response.json() : {};
  if (data?.id !== id) throw new Error("Could not verify the existing Paddle checkout.");
  return data as { status: string; subscription_id?: string | null };
}

export async function openLivePaddleCheckout(config: CheckoutConfig, plan: PaidPdfPlan, userId: string) {
  const admin = createAdminClient();
  const { data: existing, error: readError } = await admin.from("live_paddle_checkouts")
    .select("plan,transaction_id").eq("user_id", userId).abortSignal(AbortSignal.timeout(2500)).maybeSingle();
  if (readError) throw readError;
  if (existing) {
    const id = existing.transaction_id as string;
    const previous = await readTransaction(config.apiKey, id);
    if (previous.status === "draft" || previous.status === "ready") {
      if (existing.plan === plan) return { state: "ready", url: paddleCheckoutUrl(config.hostedCheckout, id, undefined, true) } as const;
      if ((await readTransaction(config.apiKey, id, true)).status !== "canceled") return pending;
    } else if (previous.status === "completed" && previous.subscription_id) {
      const { data, error } = await admin.from("subscriptions").select("status")
        .eq("provider", "paddle_live").eq("user_id", userId)
        .eq("external_subscription_id", previous.subscription_id)
        .abortSignal(AbortSignal.timeout(2500)).maybeSingle();
      if (error) throw error;
      if (data?.status !== "canceled") return pending;
    } else if (previous.status !== "canceled") {
      return pending;
    }
    const { error } = await admin.from("live_paddle_checkouts").delete()
      .eq("user_id", userId).eq("transaction_id", id).abortSignal(AbortSignal.timeout(2500));
    if (error) throw error;
  }

  // Paddle creates an unpaid draft. Only the unique row's winner receives a usable link.
  const checkout = await createSandboxCheckout(config, plan, userId);
  const { data: published, error: publishError } = await admin.from("live_paddle_checkouts")
    .upsert({ user_id: userId, plan, transaction_id: checkout.searchParams.get("_ptxn") }, {
      onConflict: "user_id", ignoreDuplicates: true
    }).select("transaction_id").abortSignal(AbortSignal.timeout(2500)).maybeSingle();
  if (publishError) throw publishError;
  return published ? { state: "ready", url: checkout } as const : pending;
}
