import Link from "next/link";
import { liveCheckoutClientToken } from "@/lib/paddle-sandbox";
import PaddleCheckout from "./PaddleCheckout";

export const metadata = { title: "Checkout", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function CheckoutPage({ searchParams }: { searchParams: Promise<{ _ptxn?: string | string[] }> }) {
  const token = liveCheckoutClientToken();
  const { _ptxn: transactionId } = await searchParams;
  const ready = token && typeof transactionId === "string" && /^txn_[a-z0-9]{26}$/.test(transactionId);
  return (
    <main className="mx-auto w-full max-w-2xl px-6 py-16">
      <h1 className="text-3xl font-semibold text-ld-text">LabDraft checkout</h1>
      {ready ? <PaddleCheckout token={token} /> : <p className="mt-3 text-ld-text2">Open a checkout from the Plans page.</p>}
      <Link href="/pricing" className="mt-5 inline-block text-ld-accent underline">Back to plans</Link>
    </main>
  );
}
