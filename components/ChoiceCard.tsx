import type { ReactNode } from "react";

type Props = {
  title: string;
  description: string;
  icon: ReactNode;
  onClick: () => void;
};

/**
 * A large either/or choice — single vs multiple, paste vs upload vs one-by-one.
 *
 * Restyled onto tokens: hairline border, accent-tinted icon well, and an accent
 * border on hover rather than the old lifted glass card. Kept as a <button> so
 * the whole target stays keyboard-operable.
 */
export default function ChoiceCard({ title, description, icon, onClick }: Props) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group w-full rounded-ldMd border border-ld-border bg-ld-surface p-5 text-left transition-colors hover:border-ld-accent hover:bg-ld-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ld-accent focus-visible:ring-offset-2 focus-visible:ring-offset-ld-bg"
    >
      <span className="mb-4 grid h-10 w-10 place-items-center rounded-ldSm bg-ld-accent/10 text-ld-accent transition-colors group-hover:bg-ld-accent group-hover:text-ld-onAccent">
        {icon}
      </span>
      <span className="block text-ld15 font-medium text-ld-text">{title}</span>
      <span className="mt-2 block text-ld12 leading-relaxed text-ld-text2">{description}</span>
    </button>
  );
}
