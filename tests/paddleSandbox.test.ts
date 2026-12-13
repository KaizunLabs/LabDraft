import { createHmac } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  billingCheckoutConfig, billingEventConfig, billingPortalConfig, createSandboxCheckout,
  createSandboxPortalSession, parseSandboxSubscriptionEvent, sandboxCheckoutConfig, verifyPaddleSandboxSignature
} from "@/lib/paddle-sandbox";

const secret = "sandbox-notification-only";
const user = "11111111-1111-4111-8111-111111111111";
const planIds = { plus: "pri_" + "p".repeat(26), pro: "pri_" + "r".repeat(26), max: "pri_" + "m".repeat(26) };
const signature = (input: string) => createHmac("sha256", secret).update(input).digest("hex");
const sample = () => ({
  event_id: "evt_" + "e".repeat(26), event_type: "subscription.created",
  occurred_at: "2026-12-08T12:00:00.000001Z",
  data: {
    id: "sub_" + "s".repeat(26), status: "active", customer_id: "ctm_" + "c".repeat(26),
    custom_data: { labdraft_user: user, labdraft_binding: signature(`labdraft/paddle-sandbox/account/v1:${user}`) },
    items: [{ quantity: 1, price: { id: planIds.pro } }],
    current_billing_period: { starts_at: "2026-12-08T12:00:00Z", ends_at: "2027-01-08T12:00:00Z" }
  }
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("Paddle sandbox portal", () => {
  const customer = "ctm_" + "c".repeat(26);
  const overview = "https://sandbox-customer-portal.paddle.com/session?token=fixture";

  it("opens the sandbox portal for the requested customer", async () => {
    const fetcher = vi.fn().mockResolvedValue(Response.json({
      data: { customer_id: customer, urls: { general: { overview } } }
    }));
    vi.stubGlobal("fetch", fetcher);
    await expect(createSandboxPortalSession("pdl_sdbx_fixture", customer)).resolves.toEqual(new URL(overview));
    expect(fetcher).toHaveBeenCalledWith(`https://sandbox-api.paddle.com/customers/${customer}/portal-sessions`,
      expect.objectContaining({ method: "POST", cache: "no-store", redirect: "error" }));
  });

  it.each([
    ["ctm_" + "x".repeat(26), overview],
    [customer, "https://customer-portal.paddle.com/session?token=fixture"],
    [customer, "https://example.com/session?token=fixture"]
  ])("rejects a mismatched customer or unapproved portal URL", async (customerId, url) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({
      data: { customer_id: customerId, urls: { general: { overview: url } } }
    })));
    await expect(createSandboxPortalSession("pdl_sdbx_fixture", customer)).rejects.toThrow("Sandbox portal unavailable");
  });
});

describe("Paddle sandbox checkout", () => {
  it.each(["IN", "SA", "TN"])("creates a sandbox transaction and prefills %s for each paid plan", async (country) => {
    for (const [plan, amount] of [["plus", "299"], ["pro", "899"], ["max", "1499"]] as const) {
      const id = "txn_" + "t".repeat(26);
      const fetcher = vi.fn().mockResolvedValueOnce(Response.json({ data: {
        id: planIds[plan], status: "active", unit_price: { amount, currency_code: "USD" }, billing_cycle: { frequency: 1, interval: "month" }
      } })).mockResolvedValueOnce(Response.json({ data: { id } }));
      vi.stubGlobal("fetch", fetcher);
      const checkout = await createSandboxCheckout({
        secret, apiKey: "pdl_sdbx_test", prices: planIds,
        hostedCheckout: new URL("https://sandbox.pay.paddle.io/checkout/hsc_fixture")
      }, plan, user, country);
      expect(checkout.origin).toBe("https://sandbox.pay.paddle.io");
      expect(checkout.searchParams.get("country_code")).toBe(country);
      expect(checkout.searchParams.get("transaction_id")).toBe(id);
      expect(fetcher.mock.calls[1][0]).toBe("https://sandbox-api.paddle.com/transactions");
      expect(JSON.parse(fetcher.mock.calls[1][1].body)).toMatchObject({
        items: [{ price_id: planIds[plan], quantity: 1 }],
        custom_data: { labdraft_user: user, labdraft_binding: expect.any(String) }
      });
    }
  });

  it("does not accept a live checkout origin or a live API key", () => {
    for (const [name, value] of Object.entries({
      PADDLE_SANDBOX_CHECKOUT_ENABLED: "true", PADDLE_SANDBOX_API_KEY: "pdl_live_apikey_fixture",
      PADDLE_SANDBOX_WEBHOOK_SECRET: secret, PADDLE_SANDBOX_PLUS_PRICE_ID: planIds.plus,
      PADDLE_SANDBOX_PRO_PRICE_ID: planIds.pro, PADDLE_SANDBOX_MAX_PRICE_ID: planIds.max,
      PADDLE_SANDBOX_HOSTED_CHECKOUT_URL: "https://sandbox.pay.paddle.io/checkout/hsc_fixture"
    })) vi.stubEnv(name, value);
    expect(sandboxCheckoutConfig()).toBeNull();
    vi.stubEnv("PADDLE_SANDBOX_API_KEY", "pdl_sdbx_apikey_fixture");
    expect(sandboxCheckoutConfig()).not.toBeNull();
    vi.stubEnv("PADDLE_SANDBOX_MAX_PRICE_ID", planIds.pro);
    expect(sandboxCheckoutConfig()).toBeNull();
    vi.stubEnv("PADDLE_SANDBOX_MAX_PRICE_ID", planIds.max);
    const dashboardPath = `hsc_${"a".repeat(26)}_${"b".repeat(30)}`;
    vi.stubEnv("PADDLE_SANDBOX_HOSTED_CHECKOUT_URL", `https://sandbox-pay.paddle.io/${dashboardPath}`);
    expect(sandboxCheckoutConfig()?.hostedCheckout.pathname).toBe(`/${dashboardPath}`);
    for (const invalid of [
      `https://sandbox-pay.paddle.io.evil.test/${dashboardPath}`,
      `https://sandbox-pay.paddle.io/${dashboardPath}?transaction_id=other`,
      `https://sandbox-pay.paddle.io/settings/${dashboardPath}`
    ]) {
      vi.stubEnv("PADDLE_SANDBOX_HOSTED_CHECKOUT_URL", invalid);
      expect(sandboxCheckoutConfig()).toBeNull();
    }
    vi.stubEnv("PADDLE_SANDBOX_HOSTED_CHECKOUT_URL", "https://pay.paddle.io/checkout/hsc_fixture");
    expect(sandboxCheckoutConfig()).toBeNull();
  });
});

describe("Paddle sandbox notifications", () => {
  it("requires a current signature over the original body bytes", () => {
    const raw = JSON.stringify(sample());
    const ts = "1796731200";
    const header = `ts=${ts};h1=${signature(`${ts}:${raw}`)}`;
    const milliseconds = Number(ts) * 1000;
    expect(verifyPaddleSandboxSignature(raw, header, secret, milliseconds + 500)).toBe(true);
    expect(verifyPaddleSandboxSignature(raw + " ", header, secret, milliseconds)).toBe(false);
    expect(verifyPaddleSandboxSignature(raw, header, secret, milliseconds + 6000)).toBe(false);
  });

  it("requires an allowed price and identifies whether the checkout binding is valid", () => {
    const event = sample();
    const config = { secret, prices: planIds };
    expect(parseSandboxSubscriptionEvent(event, config)).toMatchObject({
      p_user_id: user, p_plan: "pro", p_status: "active", p_event_at: event.occurred_at
    });
    event.data.items[0].price.id = planIds.max;
    expect(parseSandboxSubscriptionEvent(event, config)).toMatchObject({ p_plan: "max", p_status: "active" });
    event.data.items[0].price.id = "pri_" + "f".repeat(26);
    expect(parseSandboxSubscriptionEvent(event, config)).toBeNull();
    event.data.items[0].price.id = planIds.plus;
    event.data.custom_data.labdraft_user = "22222222-2222-2222-2222-222222222222";
    expect(parseSandboxSubscriptionEvent(event, config)).toMatchObject({ p_user_id: null });
  });
});

describe("Live Paddle billing", () => {
  const liveCheckout = "https://labdraft.in/checkout";
  const liveKey = "pdl_live_apikey_fixture";

  function configureLive() {
    for (const [name, value] of Object.entries({
      PADDLE_BILLING_MODE: "live", PADDLE_LIVE_CHECKOUT_ENABLED: "false", PADDLE_LIVE_PORTAL_ENABLED: "false",
      PADDLE_LIVE_API_KEY: liveKey, PADDLE_LIVE_PORTAL_API_KEY: liveKey,
      PADDLE_LIVE_WEBHOOK_SECRET: secret, PADDLE_LIVE_PLUS_PRICE_ID: planIds.plus,
      PADDLE_LIVE_PRO_PRICE_ID: planIds.pro, PADDLE_LIVE_MAX_PRICE_ID: planIds.max,
      PADDLE_LIVE_CLIENT_TOKEN: "live_" + "aB0".repeat(9),
      PADDLE_SANDBOX_WEBHOOK_SECRET: "other-notification-secret"
    })) vi.stubEnv(name, value);
  }

  it("keeps the live portal and checkout independently off until enabled", () => {
    configureLive();
    expect(billingCheckoutConfig()).toBeNull();
    expect(billingPortalConfig()).toBeNull();
    expect(billingEventConfig()).toMatchObject({ secret, live: true });
    vi.stubEnv("PADDLE_LIVE_PORTAL_ENABLED", "true");
    expect(billingPortalConfig()).toEqual({ apiKey: liveKey });
    expect(billingCheckoutConfig()).toBeNull();
    vi.stubEnv("PADDLE_LIVE_CHECKOUT_ENABLED", "true");
    expect(billingCheckoutConfig()?.hostedCheckout.href).toBe(liveCheckout);
    vi.stubEnv("PADDLE_LIVE_PORTAL_ENABLED", "false");
    expect(billingPortalConfig()).toBeNull();
    expect(billingCheckoutConfig()).not.toBeNull();
  });

  it("rejects Sandbox API keys and client-side tokens in live mode", () => {
    configureLive();
    vi.stubEnv("PADDLE_LIVE_CHECKOUT_ENABLED", "true");
    vi.stubEnv("PADDLE_LIVE_PORTAL_ENABLED", "true");
    vi.stubEnv("PADDLE_LIVE_API_KEY", "pdl_sdbx_apikey_fixture");
    vi.stubEnv("PADDLE_LIVE_PORTAL_API_KEY", "pdl_sdbx_apikey_fixture");
    expect(billingCheckoutConfig()).toBeNull();
    expect(billingPortalConfig()).toBeNull();
    vi.stubEnv("PADDLE_LIVE_API_KEY", liveKey);
    vi.stubEnv("PADDLE_LIVE_CLIENT_TOKEN", "test_" + "aB0".repeat(9));
    expect(billingCheckoutConfig()).toBeNull();
    vi.stubEnv("PADDLE_LIVE_WEBHOOK_SECRET", "");
    expect(billingEventConfig()).toBeNull();
  });

  it("creates a live transaction with an account binding that Sandbox cannot use", async () => {
    configureLive();
    vi.stubEnv("PADDLE_LIVE_CHECKOUT_ENABLED", "true");
    const id = "txn_" + "t".repeat(26);
    const fetcher = vi.fn().mockResolvedValueOnce(Response.json({ data: {
      id: planIds.pro, status: "active", unit_price: { amount: "899", currency_code: "USD" },
      billing_cycle: { frequency: 1, interval: "month" }
    } })).mockResolvedValueOnce(Response.json({ data: { id } }));
    vi.stubGlobal("fetch", fetcher);
    const checkout = await createSandboxCheckout(billingCheckoutConfig()!, "pro", user, "IN");
    expect(checkout.href).toBe(`${liveCheckout}?_ptxn=${id}`);
    expect(fetcher.mock.calls.map(([url]) => url)).toEqual([
      `https://api.paddle.com/prices/${planIds.pro}`, "https://api.paddle.com/transactions"
    ]);
    const event = sample();
    expect(parseSandboxSubscriptionEvent(event, billingEventConfig()!)).toMatchObject({ p_user_id: null });
    const transaction = JSON.parse(fetcher.mock.calls[1][1].body);
    expect(transaction.checkout).toEqual({ url: liveCheckout });
    event.data.custom_data = transaction.custom_data;
    expect(parseSandboxSubscriptionEvent(event, billingEventConfig()!)).toMatchObject({ p_user_id: user });
    expect(parseSandboxSubscriptionEvent(event, { secret, prices: planIds })).toMatchObject({ p_user_id: null });
  });

  it("requests a live portal session and requires a live portal URL", async () => {
    const customer = "ctm_" + "c".repeat(26);
    const overview = "https://customer-portal.paddle.com/session?token=fixture";
    const response = (url: string) => Response.json({ data: { customer_id: customer, urls: { general: { overview: url } } } });
    const fetcher = vi.fn().mockResolvedValueOnce(response(overview))
      .mockResolvedValueOnce(response(overview.replace("customer-portal", "sandbox-customer-portal")));
    vi.stubGlobal("fetch", fetcher);
    await expect(createSandboxPortalSession(liveKey, customer, true)).resolves.toEqual(new URL(overview));
    expect(fetcher).toHaveBeenCalledWith(`https://api.paddle.com/customers/${customer}/portal-sessions`,
      expect.objectContaining({ redirect: "error" }));
    await expect(createSandboxPortalSession(liveKey, customer, true)).rejects.toThrow();
  });
});
