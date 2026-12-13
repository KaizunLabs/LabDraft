import { redirect } from "next/navigation";
import ButtonLink from "@/components/ui/ButtonLink";
import Eyebrow from "@/components/ui/Eyebrow";
import { getViewer } from "@/lib/auth/viewer";
import { generationLimit } from "@/lib/auth/capabilities";
import { PDF_PLANS, isPaidPdfPlan } from "@/lib/pdf-plans";
import { billingPortalConfig, paddleLiveMode, readAccountPdfPlan, readSandboxSubscription } from "@/lib/paddle-sandbox";
import PortalButton from "./PortalButton";

export const metadata = { title: "Plan and billing", robots: { index: false, follow: false } };

const formatDate = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" });

export default async function BillingPage() {
  const viewer = await getViewer();
  const { userId } = viewer;
  if (!userId) redirect("/auth/login?next=%2Fdashboard%2Fbilling");
  const [plan, subscriptionRead] = await Promise.all([
    readAccountPdfPlan(userId),
    readSandboxSubscription(userId).then((record) => ({ record, unavailable: false }), () => ({ record: null, unavailable: true }))
  ]);
  const subscription = subscriptionRead.record;
  const subscriptionPlan: unknown = subscription?.plan;
  const allowance = plan ? PDF_PLANS[plan] : null;
  const monthlyLimit = generationLimit(viewer, plan ?? undefined);
  const date = subscription?.cancel_at ?? subscription?.current_period_end;
  const canManage = Boolean(subscription?.external_customer_id && billingPortalConfig());
  const sandbox = paddleLiveMode() ? "" : " sandbox";
  return (
    <main className="mx-auto w-full max-w-3xl px-6 py-10">
      <Eyebrow>Account</Eyebrow>
      <h1 className="mt-3 font-display text-ldTitle font-bold text-ld-text">Plan and billing</h1>
      <section className="mt-6 rounded-ldLg border border-ld-border bg-ld-surface p-6">
        <h2 className="text-lg font-semibold">Current plan</h2>
        <p className="mt-2 text-sm text-ld-text2">
          {allowance ? `${allowance.label} · ${allowance.pdfs} new PDFs per week` : "Plan information is temporarily unavailable."}
        </p>
        {plan ? <p className="mt-2 text-sm text-ld-text2">
          {monthlyLimit === null ? "Unlimited practical generations" : `${monthlyLimit} practical generations per month`}
        </p> : null}
        <p className="mt-2 text-sm text-ld-text2">PDF allowances reset Mondays at 00:00 UTC. Word downloads have no effect on this allowance.</p>
        <div className="mt-5"><ButtonLink href="/pricing">Compare plans</ButtonLink></div>
      </section>
      <section className="mt-5 rounded-ldLg border border-ld-border bg-ld-surface p-6">
        <h2 className="text-lg font-semibold">Billing history</h2>
        {subscriptionRead.unavailable ? <p role="status" className="mt-2 text-sm text-ld-text2">Billing details are temporarily unavailable.</p>
          : subscription ? (
            <div className="mt-2 space-y-3 text-sm text-ld-text2">
              <p>Last{sandbox} subscription{isPaidPdfPlan(subscriptionPlan) ? ` · ${PDF_PLANS[subscriptionPlan].label}` : ""} · {subscription.status.replaceAll("_", " ")}</p>
              {date ? <p>{subscription.cancel_at ? "Scheduled change" : "Billing period end"} · {formatDate.format(new Date(date))} (UTC)</p> : null}
              {canManage ? <PortalButton /> : <p>Billing management is currently unavailable.</p>}
            </div>
          ) : <p className="mt-2 text-sm text-ld-text2">No{sandbox} billing history for this account.</p>}
      </section>
      <div className="mt-5"><ButtonLink href="/dashboard">Back to dashboard</ButtonLink></div>
    </main>
  );
}
