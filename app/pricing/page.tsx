import Link from "next/link";

export const metadata = { title: "Plans" };

const plans = [
  { name: "Free", price: "0", practicals: 5, pdfs: 3 },
  { name: "Plus", price: "2.99", practicals: 15, pdfs: 15 },
  { name: "Pro", price: "8.99", practicals: 35, pdfs: 50 },
  { name: "Max", price: "14.99", practicals: 60, pdfs: 120 }
];

export default function PricingPage() {
  return (
    <main className="mx-auto max-w-3xl px-6 py-16 text-ld-text">
      <h1 className="text-3xl font-bold">LabDraft plans</h1>
      <p className="mt-3 text-ld-text2">Planned subscription prices and allowances. Paid checkout is currently unavailable.</p>
      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        {plans.map(({ name, price, practicals, pdfs }) => (
          <section key={name} className="card-ld card-ld-static space-y-2 p-6">
            <h2 className="text-xl font-semibold">{name}</h2>
            <p className="text-xl">US${price} per month</p>
            <p>{practicals} practical generations per month</p>
            <p>{pdfs} new PDF downloads per week</p>
          </section>
        ))}
      </div>
      <Link href="/refunds" className="mt-6 inline-block underline">Refund and cancellation policy</Link>
    </main>
  );
}
