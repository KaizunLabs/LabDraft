"use client";

import { useRef, useState } from "react";
import { PAID_PDF_PLANS, PDF_PLANS, PRACTICAL_GENERATIONS_PER_MONTH, type PaidPdfPlan, type PdfPlan } from "@/lib/pdf-plans";

export default function PlanCheckout({ current, checkoutEnabled, live }: { current: PdfPlan | null; checkoutEnabled: boolean; live: boolean }) {
  const [country, setCountry] = useState("");
  const [busy, setBusy] = useState<PaidPdfPlan | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const inFlight = useRef(false);

  async function start(plan: PaidPdfPlan) {
    if (!checkoutEnabled || inFlight.current || current !== "free") return;
    inFlight.current = true;
    setBusy(plan);
    setMessage(null);
    try {
      const response = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan, ...(country ? { country } : {}) }),
        signal: AbortSignal.timeout(live ? 30_000 : 15_000)
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || typeof result?.url !== "string") {
        throw new Error(result?.error ?? "Could not start checkout. Please try again.");
      }
      window.location.assign(result.url);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not start checkout. Please try again.");
      setBusy(null);
      inFlight.current = false;
    }
  }

  return (
    <>
      {checkoutEnabled && !live && current === "free" ? (
        <label className="mb-5 block max-w-xs text-sm">
          Checkout country
          <select
            className="mt-2 w-full rounded-lg border border-current/20 bg-ld-surface px-3 py-2 text-ld-text"
            value={country}
            disabled={busy !== null}
            onChange={(event) => setCountry(event.target.value)}
          >
            <option value="">Choose in checkout</option>
            <option value="IN">India</option>
            <option value="SA">Saudi Arabia</option>
            <option value="TN">Tunisia</option>
          </select>
        </label>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <section className="rounded-xl border border-current/15 bg-ld-surface p-6">
          <h2 className="text-xl font-semibold">Free</h2>
          <p className="mt-2 text-2xl font-semibold">US$0<span className="text-sm font-normal"> / month</span></p>
          <p className="mt-2 text-sm text-ld-text2">{PDF_PLANS.free.pdfs} new PDF downloads per week</p>
          <p className="mt-2 text-sm text-ld-text2">{PRACTICAL_GENERATIONS_PER_MONTH.free} practical generations per month</p>
          {current === "free" ? <p className="mt-5 text-sm text-ld-text2">Current plan</p> : null}
        </section>
        {PAID_PDF_PLANS.map((plan) => {
          const details = PDF_PLANS[plan];
          const action = live ? `Subscribe to ${details.label}` : `Try ${details.label}`;
          return (
            <section key={plan} className="rounded-xl border border-current/15 bg-ld-surface p-6">
              <h2 className="text-xl font-semibold">{details.label}</h2>
              <p className="mt-2 text-2xl font-semibold">US${ (details.monthlyCents / 100).toFixed(2) }<span className="text-sm font-normal"> / month</span></p>
              <p className="mt-2 text-sm text-ld-text2">{details.pdfs} new PDF downloads per week</p>
              <p className="mt-2 text-sm text-ld-text2">{PRACTICAL_GENERATIONS_PER_MONTH[plan]} practical generations per month</p>
              {current === plan ? <p className="mt-5 text-sm text-ld-text2">Current plan</p> : checkoutEnabled && current === "guest" ? (
                <a href="/auth/login?next=%2Fpricing" className="btn-ld-primary mt-5 w-full">Sign in to {live ? "subscribe to" : "try"} {details.label}</a>
              ) : checkoutEnabled && current === "free" ? (
                <button type="button" className="btn-ld-primary mt-5 w-full" onClick={() => start(plan)}
                  disabled={busy !== null}>
                  {busy === plan ? "Opening checkout…" : action}
                </button>
              ) : null}
            </section>
          );
        })}
      </div>
      <div role="status" className="mt-4 text-sm text-ld-accent">
        {message ?? (current === null ? "Plan details are temporarily unavailable. Refresh to try again." : null)}
      </div>
    </>
  );
}
