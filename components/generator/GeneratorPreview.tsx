import DocumentPreviewCard, { type PreviewSection } from "@/components/ui/DocumentPreviewCard";
import type { PracticalLabType } from "@/lib/lab-types";

/**
 * The generator's live document preview: the shape of the manual as the form
 * is filled in.
 *
 * The header block takes the real subject and practical number and the heading
 * takes the real aim, because those exist the moment they are typed. Section
 * bodies stay as skeleton rules because the sections genuinely do not exist
 * until the model has written them — showing placeholder prose there would be
 * inventing content the user has not generated.
 *
 * Server Component. It receives plain strings, so it serves both the
 * programming and general flows without knowing which hook produced them.
 *
 * Three states, all designed rather than defaulted:
 *   idle      nothing typed yet — skeletons only, "Preview"
 *   drafting  a request is in flight — "Drafting"
 *   ready     a result exists — "Ready"
 */

/** Uneven on purpose, so the block reads as prose rather than a loading bar. */
const PROGRAMMING_SECTIONS: PreviewSection[] = [
  { label: "Aim", skeleton: ["92%", "68%"] },
  { label: "Theory", skeleton: ["97%", "100%", "88%", "54%"] },
  { label: "Algorithm", skeleton: ["74%", "81%", "63%"] },
  { label: "Code", skeleton: ["58%", "86%", "71%", "44%"] }
];

const GENERAL_SECTIONS: PreviewSection[] = [
  { label: "Aim", skeleton: ["92%", "68%"] },
  { label: "Apparatus", skeleton: ["84%", "61%"] },
  { label: "Procedure", skeleton: ["97%", "100%", "88%", "54%"] },
  { label: "Observations", skeleton: ["71%", "83%", "49%"] }
];

export default function GeneratorPreview({
  labType,
  subject,
  practicalNumber,
  aim,
  loading,
  hasResult
}: {
  labType: PracticalLabType;
  subject: string;
  /** Both form hooks hold this as a number, defaulting to 1. */
  practicalNumber: number;
  aim: string;
  loading: boolean;
  hasResult: boolean;
}) {
  const meta = [
    subject.trim(),
    Number.isFinite(practicalNumber) ? `Practical ${practicalNumber}` : ""
  ]
    .filter(Boolean)
    .join(" · ");

  const status = loading ? "Drafting" : hasResult ? "Ready" : "Preview";

  return (
    <DocumentPreviewCard
      status={status}
      meta={meta || undefined}
      title={aim.trim() || undefined}
      sections={labType === "general" ? GENERAL_SECTIONS : PROGRAMMING_SECTIONS}
    />
  );
}
