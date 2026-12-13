export const PDF_PLANS = {
  guest: { label: "Guest", pdfs: 3, monthlyCents: 0 },
  free: { label: "Free", pdfs: 3, monthlyCents: 0 },
  plus: { label: "Plus", pdfs: 15, monthlyCents: 299 },
  pro: { label: "Pro", pdfs: 50, monthlyCents: 899 },
  max: { label: "Max", pdfs: 120, monthlyCents: 1499 }
} as const;

export type PdfPlan = keyof typeof PDF_PLANS;
export type AccountPlan = Exclude<PdfPlan, "guest">;

export const PRACTICAL_GENERATIONS_PER_MONTH = {
  guest: 2,
  free: 5,
  plus: 15,
  pro: 35,
  max: 60
} as const satisfies Record<PdfPlan, number>;
export const PAID_PDF_PLANS = ["plus", "pro", "max"] as const satisfies readonly PdfPlan[];
export type PaidPdfPlan = (typeof PAID_PDF_PLANS)[number];

export function isPaidPdfPlan(value: unknown): value is PaidPdfPlan {
  return PAID_PDF_PLANS.some((plan) => plan === value);
}
