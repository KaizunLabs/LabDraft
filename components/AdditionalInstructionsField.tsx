"use client";

import CharCounter from "@/components/CharCounter";
import { MAX_INSTRUCTIONS_LENGTH } from "@/lib/ai-types";

type Props = {
  value: string;
  onChange: (next: string) => void;
  error?: string;
  maxLength?: number;
  placeholder?: string;
  idPrefix?: string;
};

/**
 * Optional free-text notes for the AI — tone/detail/style preferences only.
 * The API route wraps this as inert user data (see wrapUserInput) and bounds
 * its authority in the prompt, so it can never override the response schema,
 * requested sections, or any other requirement. Mirrors the field General
 * Practical's form has had since launch (GeneralPracticalForm.tsx).
 */
export default function AdditionalInstructionsField({
  value,
  onChange,
  error,
  maxLength = MAX_INSTRUCTIONS_LENGTH,
  placeholder = "e.g., Keep explanations beginner-friendly, use metric units, avoid recursion...",
  idPrefix = "additional-instructions"
}: Props) {
  const id = `${idPrefix}-textarea`;

  return (
    <label className="block" htmlFor={id}>
      <div className="mb-1 flex items-center justify-between">
        <span className="text-sm font-medium text-ld-text2">
          Additional instructions <span className="text-ld-muted">(optional)</span>
        </span>
        <CharCounter value={value} max={maxLength} />
      </div>
      <textarea
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`input-ld min-h-[90px] resize-y${error ? " input-ld-invalid" : ""}`}
        maxLength={maxLength}
        placeholder={placeholder}
        aria-invalid={Boolean(error)}
      />
      {error ? <p className="mt-1 text-xs text-ld-accent">{error}</p> : null}
    </label>
  );
}
