import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";
import { PAID_PDF_PLANS, PDF_PLANS, isPaidPdfPlan, type AccountPlan, type PaidPdfPlan } from "./pdf-plans";
import { createClient } from "./supabase/server";
import { SITE_URL } from "./site-config";

const API_ORIGIN = "https://sandbox-api.paddle.com";
export const LIVE_API_ORIGIN = "https://api.paddle.com";
const LIVE_PROVIDER = "paddle_live";
const PADDLE_PRICE_ID = /^pri_[a-z0-9]{26}$/;
const USER_ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const EVENT_TYPES = new Set([
  "subscription.created", "subscription.activated", "subscription.trialing", "subscription.updated",
  "subscription.past_due", "subscription.paused", "subscription.resumed", "subscription.canceled"
]);

export function sandboxEventConfig() {
  const secret = process.env.PADDLE_SANDBOX_WEBHOOK_SECRET?.trim();
  const prices = {
    plus: process.env.PADDLE_SANDBOX_PLUS_PRICE_ID?.trim() ?? "",
    pro: process.env.PADDLE_SANDBOX_PRO_PRICE_ID?.trim() ?? "",
    max: process.env.PADDLE_SANDBOX_MAX_PRICE_ID?.trim() ?? ""
  };
  const ids = Object.values(prices);
  if (!secret || !ids.every((id) => PADDLE_PRICE_ID.test(id)) || new Set(ids).size !== ids.length) return null;
  return { secret, prices };
}

export function sandboxCheckoutConfig() {
  if (process.env.PADDLE_SANDBOX_CHECKOUT_ENABLED !== "true") return null;
  const events = sandboxEventConfig();
  const apiKey = process.env.PADDLE_SANDBOX_API_KEY?.trim();
  if (!events || !apiKey?.includes("_sdbx_")) return null;
  const hostedCheckout = URL.parse(process.env.PADDLE_SANDBOX_HOSTED_CHECKOUT_URL ?? "");
  if (!hostedCheckout || hostedCheckout.username || hostedCheckout.password || hostedCheckout.search || hostedCheckout.hash) return null;
  const dashboardLink = hostedCheckout.origin === "https://sandbox-pay.paddle.io" &&
    /^\/hsc_[a-z0-9]{26}_[a-z0-9]+\/?$/.test(hostedCheckout.pathname);
  const documentedLink = hostedCheckout.origin === "https://sandbox.pay.paddle.io" &&
    /^\/checkout\/hsc_[a-z0-9_]+\/?$/.test(hostedCheckout.pathname);
  if (!dashboardLink && !documentedLink) return null;
  return { ...events, apiKey, hostedCheckout };
}

export function sandboxPortalConfig() {
  if (process.env.PADDLE_SANDBOX_PORTAL_ENABLED === "true") {
    const apiKey = process.env.PADDLE_SANDBOX_PORTAL_API_KEY?.trim();
    return apiKey?.includes("_sdbx_") ? { apiKey } : null;
  }
  return sandboxCheckoutConfig();
}

export function paddleLiveMode() {
  return process.env.PADDLE_BILLING_MODE === "live";
}

export function canStartPaddleCheckout(userId?: string | null): boolean {
  const testUser = process.env.PADDLE_LIVE_TEST_USER_ID?.trim();
  return !paddleLiveMode() || !testUser ||
    (USER_ID.test(testUser) && userId === testUser);
}

export function billingEventConfig() {
  if (!paddleLiveMode()) return sandboxEventConfig();
  const secret = process.env.PADDLE_LIVE_WEBHOOK_SECRET?.trim();
  const prices = {
    plus: process.env.PADDLE_LIVE_PLUS_PRICE_ID?.trim() ?? "",
    pro: process.env.PADDLE_LIVE_PRO_PRICE_ID?.trim() ?? "",
    max: process.env.PADDLE_LIVE_MAX_PRICE_ID?.trim() ?? ""
  };
  const ids = Object.values(prices);
  if (!secret || !ids.every((id) => PADDLE_PRICE_ID.test(id)) || new Set(ids).size !== ids.length) return null;
  return { secret, prices, live: true as const };
}

export function liveCheckoutClientToken() {
  const testUser = process.env.PADDLE_LIVE_TEST_USER_ID?.trim() ?? "";
  if (!paddleLiveMode() || (process.env.PADDLE_LIVE_CHECKOUT_ENABLED !== "true" && !USER_ID.test(testUser))) return null;
  const token = process.env.PADDLE_LIVE_CLIENT_TOKEN?.trim();
  return token && /^live_[a-zA-Z0-9]{27}$/.test(token) ? token : null;
}

export function billingCheckoutConfig() {
  if (!paddleLiveMode()) return sandboxCheckoutConfig();
  if (!liveCheckoutClientToken()) return null;
  const events = billingEventConfig();
  const apiKey = process.env.PADDLE_LIVE_API_KEY?.trim();
  const site = URL.parse(SITE_URL);
  if (!events || !apiKey?.startsWith("pdl_live_apikey_") || site?.protocol !== "https:" ||
      site.username || site.password) return null;
  return { ...events, apiKey, hostedCheckout: new URL("/checkout", site.origin), live: true as const };
}

export function billingPortalConfig() {
  if (!paddleLiveMode()) return sandboxPortalConfig();
  if (process.env.PADDLE_LIVE_PORTAL_ENABLED !== "true") return null;
  const apiKey = process.env.PADDLE_LIVE_PORTAL_API_KEY?.trim();
  return apiKey?.startsWith("pdl_live_apikey_") ? { apiKey } : null;
}

function mac(secret: string, value: string): string {
  return createHmac("sha256", secret).update(value).digest("hex");
}

function matchesMac(signature: unknown, expected: string): boolean {
  return typeof signature === "string" && /^[0-9a-f]{64}$/.test(signature) &&
    timingSafeEqual(Buffer.from(signature, "hex"), Buffer.from(expected, "hex"));
}

function accountBinding(secret: string, user: string, live = false): string {
  return mac(secret, `labdraft/paddle-${live ? "live" : "sandbox"}/account/v1:${user}`);
}

export function verifyPaddleSandboxSignature(raw: string, header: string, secret: string, now = Date.now()): boolean {
  const parts = header.split(";").map((item) => item.trim());
  const timestamps = parts.filter((part) => part.startsWith("ts="));
  const ts = timestamps[0]?.slice(3) ?? "";
  if (timestamps.length !== 1 || !/^\d{10}$/.test(ts) || Math.abs(now - Number(ts) * 1000) > 5000) return false;
  const expected = mac(secret, `${ts}:${raw}`);
  return parts.some((part) => part.startsWith("h1=") && matchesMac(part.slice(3), expected));
}

export async function readAccountPdfPlan(userId: string): Promise<AccountPlan | null> {
  try {
    const { data, error } = await (await createClient()).rpc("get_pdf_plan", {
      p_user_id: userId, ...(paddleLiveMode() ? { p_provider: LIVE_PROVIDER } : {})
    })
      .abortSignal(AbortSignal.timeout(2500));
    if (!error && (data === "free" || isPaidPdfPlan(data))) return data;
  } catch {
    // A billing read can be retried without starting another checkout.
  }
  return null;
}

export async function readSandboxSubscription(userId: string) {
  const { data, error } = await (await createClient()).from("subscriptions")
    .select("plan,status,external_customer_id,current_period_end,cancel_at")
    .eq("user_id", userId)
    .eq("provider", paddleLiveMode() ? LIVE_PROVIDER : "paddle_sandbox")
    .order("provider_event_at", { ascending: false, nullsFirst: false })
    .limit(1)
    .abortSignal(AbortSignal.timeout(2500))
    .maybeSingle();
  if (error) throw new Error("Could not read the sandbox subscription.");
  return data;
}

export async function hasUnclosedLiveSubscription(userId: string): Promise<boolean> {
  const { data, error } = await (await createClient()).from("subscriptions")
    .select("id")
    .eq("user_id", userId)
    .eq("provider", LIVE_PROVIDER)
    // A paused Paddle subscription is stored as expired and can still resume.
    .neq("status", "canceled")
    .limit(1)
    .abortSignal(AbortSignal.timeout(2500))
    .maybeSingle();
  if (error) throw new Error("Could not check existing live subscriptions.");
  return data !== null;
}

export async function createSandboxPortalSession(apiKey: string, customerId: string, live = false) {
  if (!/^ctm_[a-z0-9]{26}$/.test(customerId)) throw new Error("Invalid sandbox customer.");
  const response = await fetch(`${live ? LIVE_API_ORIGIN : API_ORIGIN}/customers/${customerId}/portal-sessions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: "{}",
    signal: AbortSignal.timeout(8000),
    cache: "no-store",
    redirect: "error"
  });
  const { data } = response.ok ? await response.json() : {};
  const overview = data?.urls?.general?.overview;
  const url = typeof overview === "string" ? URL.parse(overview) : null;
  const portalOrigin = live ? "https://customer-portal.paddle.com" : "https://sandbox-customer-portal.paddle.com";
  if (data?.customer_id !== customerId || url?.origin !== portalOrigin ||
      url.username || url.password) throw new Error("Sandbox portal unavailable.");
  return url;
}

export async function createSandboxCheckout(
  config: NonNullable<ReturnType<typeof sandboxCheckoutConfig>> & { live?: boolean }, plan: PaidPdfPlan, userId: string, country?: string
): Promise<URL> {
  const priceId = config.prices[plan];
  const headers = { Authorization: `Bearer ${config.apiKey}`, "Content-Type": "application/json" };
  const signal = AbortSignal.timeout(8000);
  const origin = config.live ? LIVE_API_ORIGIN : API_ORIGIN;
  const price = await fetch(`${origin}/prices/${priceId}`, { headers, signal, redirect: "error", cache: "no-store" });
  const { data } = price.ok ? await price.json() : {};
  if (data?.id !== priceId || data?.status !== "active" ||
      data?.unit_price?.amount !== String(PDF_PLANS[plan].monthlyCents) || data?.unit_price?.currency_code !== "USD" ||
      data?.billing_cycle?.interval !== "month" || data?.billing_cycle?.frequency !== 1) {
    throw new Error("Unexpected Paddle sandbox price configuration");
  }
  const transaction = await fetch(`${origin}/transactions`, {
    method: "POST", headers, signal, redirect: "error", cache: "no-store",
    body: JSON.stringify({
      collection_mode: "automatic",
      items: [{ price_id: priceId, quantity: 1 }],
      ...(config.live ? { checkout: { url: config.hostedCheckout.href } } : {}),
      custom_data: { labdraft_user: userId, labdraft_binding: accountBinding(config.secret, userId, config.live) }
    })
  });
  const id = transaction.ok ? (await transaction.json()).data?.id : undefined;
  if (typeof id !== "string" || !/^txn_[a-z0-9]{26}$/.test(id)) throw new Error("Invalid Paddle sandbox transaction");
  return paddleCheckoutUrl(config.hostedCheckout, id, country, config.live);
}

export function paddleCheckoutUrl(hostedCheckout: URL, id: string, country?: string, live = false): URL {
  const checkout = new URL(hostedCheckout);
  checkout.searchParams.set(live ? "_ptxn" : "transaction_id", id);
  if (country && !live) checkout.searchParams.set("country_code", country);
  return checkout;
}

function object(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? value as Record<string, unknown> : {};
}

function timestamp(value: unknown): string | null {
  return typeof value === "string" && Number.isFinite(Date.parse(value)) ? value : null;
}

export function parseSandboxSubscriptionEvent(
  raw: unknown, config: NonNullable<ReturnType<typeof sandboxEventConfig>> & { live?: boolean }
) {
  const event = object(raw);
  if (typeof event.event_type !== "string" || !EVENT_TYPES.has(event.event_type)) return null;
  const data = object(event.data);
  const custom = object(data.custom_data);
  const candidate = custom.labdraft_user;
  const user = typeof candidate === "string" && USER_ID.test(candidate) &&
    matchesMac(custom.labdraft_binding, accountBinding(config.secret, candidate, config.live)) ? candidate : null;

  if (!Array.isArray(data.items) || data.items.length !== 1 || object(data.items[0]).quantity !== 1) return null;
  const priceId = object(object(data.items[0]).price).id;
  const plan = PAID_PDF_PLANS.find((candidate) => config.prices[candidate] === priceId);
  const occurred = timestamp(event.occurred_at);
  if (!plan || !occurred || typeof event.event_id !== "string" || !/^evt_[a-z0-9]{26}$/.test(event.event_id) ||
      typeof data.id !== "string" || !/^sub_[a-z0-9]{26}$/.test(data.id) ||
      typeof data.customer_id !== "string" || !/^ctm_[a-z0-9]{26}$/.test(data.customer_id)) return null;

  const status = data.status === "paused" ? "expired" : data.status;
  if (status !== "active" && status !== "trialing" && status !== "past_due" && status !== "canceled" && status !== "expired") return null;
  const period = object(data.current_billing_period);
  const periodStart = timestamp(period.starts_at);
  const periodEnd = timestamp(period.ends_at);
  if ((status === "active" || status === "trialing") && (!periodStart || !periodEnd || Date.parse(periodEnd) <= Date.parse(periodStart))) {
    return null;
  }
  const scheduled = object(data.scheduled_change);
  const cancelAt = scheduled.action === "cancel" || scheduled.action === "pause" ? timestamp(scheduled.effective_at) : null;

  return {
    p_user_id: user, p_plan: plan, p_status: status, p_subscription_id: data.id, p_customer_id: data.customer_id,
    p_event_id: event.event_id, p_event_at: occurred, p_period_start: periodStart, p_period_end: periodEnd, p_cancel_at: cancelAt
  };
}
