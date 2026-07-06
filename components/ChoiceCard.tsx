import type { ReactNode } from "react";

type Props = {
  title: string;
  description: string;
  icon: ReactNode;
  onClick: () => void;
};

export default function ChoiceCard({ title, description, icon, onClick }: Props) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="choice-card group w-full text-left"
    >
      <div className="icon-ld-glass mb-4 h-11 w-11 text-ld-accent transition-colors duration-300 group-hover:text-ld-text">
        {icon}
      </div>
      <div className="text-lg font-semibold text-ld-text">{title}</div>
      <p className="mt-2 text-sm leading-relaxed text-ld-text2">{description}</p>
    </button>
  );
}
