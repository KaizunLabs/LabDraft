import Link from "next/link";

export const metadata = { title: "Refund Policy" };

export default function RefundsPage() {
  return (
    <main className="mx-auto max-w-3xl space-y-6 px-6 py-16 text-ld-text">
      <h1 className="text-3xl font-bold">Refund Policy</h1>
      <section className="space-y-2">
        <h2 className="text-xl font-semibold">Request a refund</h2>
        <p>For LabDraft purchases made through Paddle, request a refund through the support link in your receipt or through <a className="underline" href="https://paddle.net/">Paddle buyer support</a>. Eligibility follows <a className="underline" href="https://www.paddle.com/legal/refund-policy">Paddle’s Refund Policy</a> and applicable consumer rights.</p>
      </section>
      <section className="space-y-2">
        <h2 className="text-xl font-semibold">Cancel a subscription</h2>
        <p>Use the Manage subscription link in your Paddle confirmation email or contact Paddle buyer support. Cancellation takes effect at the end of the current billing period.</p>
      </section>
      <Link href="/pricing" className="underline">View plans</Link>
    </main>
  );
}
