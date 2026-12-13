import Link from "next/link";
import { getViewer } from "@/lib/auth/viewer";
import { billingCheckoutConfig, canStartPaddleCheckout, hasUnclosedLiveSubscription, paddleLiveMode, readAccountPdfPlan } from "@/lib/paddle-sandbox";
import PlanCheckout from "./PlanCheckout";
import { PDF_PLANS, PRACTICAL_GENERATIONS_PER_MONTH } from "@/lib/pdf-plans";

export const metadata = { title: "Plans", robots: { index: false, follow: true } };
export const dynamic = "force-dynamic";

export default async function PricingPage() {
  const live = paddleLiveMode();
  const viewer = await getViewer();
  const checkoutEnabled = Boolean(billingCheckoutConfig()) && canStartPaddleCheckout(viewer.userId);
  const current = viewer.userId ? await readAccountPdfPlan(viewer.userId) : "guest";
  const existingSubscription = checkoutEnabled && live && viewer.userId && current === "free"
    ? await hasUnclosedLiveSubscription(viewer.userId).catch(() => null)
    : false;
  return (
    <main className="mx-auto w-full max-w-3xl px-5 py-12 sm:px-8">
      <h1 className="text-3xl font-semibold text-ld-text">LabDraft plans</h1>
      <p className="mb-6 mt-3 text-sm text-ld-text2">
        {checkoutEnabled
          ? live ? "Plan changes appear after Paddle confirms your subscription." : "Test checkout uses Paddle Sandbox. Plan changes appear after Paddle confirms them."
          : "Compare practical generation and PDF allowances. Paid checkout is currently unavailable."}
      </p>
      <p className="mb-5 text-sm text-ld-text2">
        Guest access includes {PRACTICAL_GENERATIONS_PER_MONTH.guest} practical generations per month and {PDF_PLANS.guest.pdfs} new PDFs per week.
      </p>
      <PlanCheckout current={current} checkoutEnabled={checkoutEnabled && existingSubscription === false} live={live} />
      {existingSubscription === true ? <p className="mt-3 text-sm text-ld-text2">Manage your existing subscription in Plan and billing.</p> : null}
      {existingSubscription === null ? <p role="status" className="mt-3 text-sm text-ld-text2">Could not check your existing subscription. Refresh to try again.</p> : null}
      {viewer.userId ? <Link href="/dashboard/billing" className="mt-5 inline-block text-ld-accent underline">View my billing</Link> : null}
      <p className="mt-3 text-sm text-ld-text2">Practical generation resets on the first of each month at 00:00 UTC. PDF allowances reset Mondays at 00:00 UTC. Re-downloads of an unchanged PDF are free.</p>
      <Link href="/refunds" className="mt-3 inline-block text-sm text-ld-accent underline">Refund and cancellation policy</Link>
    </main>
  );
}
