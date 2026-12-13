import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Refund Policy" };

export default function RefundsPage() {
  return (
    <main className="page-fade-in relative min-h-screen bg-ld-bg text-ld-text">
      <div className="mx-auto max-w-3xl px-6 py-16">
        <h1 className="text-3xl font-bold tracking-tight">Refund Policy</h1>
        <div className="card-ld card-ld-static mt-8 space-y-6 text-sm leading-relaxed text-ld-text2">
          <section>
            <h2 className="mb-2 text-base font-semibold text-ld-text">Request a refund</h2>
            <p>
              For LabDraft purchases made through Paddle, Paddle handles payment support and refund requests.
              Request a refund through the support link in your receipt or visit{" "}
              <a href="https://paddle.net/" className="text-ld-text underline">Paddle buyer support</a>.
              Eligibility is governed by{" "}
              <a href="https://www.paddle.com/legal/refund-policy" className="text-ld-text underline">Paddle’s Refund Policy</a>{" "}
              and applicable consumer rights.
            </p>
          </section>
          <section>
            <h2 className="mb-2 text-base font-semibold text-ld-text">Cancel a subscription</h2>
            <p>
              To stop the next renewal, open the Manage subscription link in your Paddle confirmation email
              or go to <Link href="/dashboard/billing" className="text-ld-text underline">Plan and billing</Link>.
              Cancellation takes effect at the end of the current billing period. For a payment you already
              made, use the refund request above.
            </p>
          </section>
        </div>
      </div>
    </main>
  );
}
