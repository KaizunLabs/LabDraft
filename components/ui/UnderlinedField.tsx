"use client";

import { forwardRef, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";

/**
 * The redesign's field treatment: a mono uppercase label above large value
 * text, sitting on a single 1px rule. No box, no fill, no radius.
 *
 * Three variants share one shell so a form can mix them without the label,
 * spacing or focus treatment drifting between them.
 *
 * Accessibility: the label is a real <label> bound by id, so the mono styling
 * costs nothing semantically. `describedBy` wires help/error text through
 * aria-describedby rather than leaving it visually-adjacent-only.
 *
 * Error state is part of the design, not an afterthought: the rule turns
 * --ld-danger and the message renders in the same mono scale as the label, so
 * an invalid field changes weight without changing layout height. It uses the
 * danger token rather than --ld-warm, whose contract is decorative fills only,
 * and rather than the accent, which is the brand and would read as "correct".
 */
type Shared = {
  id: string;
  label: string;
  /** Help text under the rule. Replaced by `error` when that is set. */
  hint?: ReactNode;
  error?: string | null;
  /** Right-aligned adornment on the label row — e.g. a character counter. */
  labelAside?: ReactNode;
  /** Uses the normal secondary-text tier instead of the intentionally dim label tier. */
  highContrast?: boolean;
  className?: string;
};

function FieldShell({
  id,
  label,
  hint,
  error,
  labelAside,
  highContrast = false,
  className = "",
  children
}: Shared & { children: ReactNode }) {
  return (
    <div className={`min-w-0 ${className}`} data-invalid={error ? "true" : undefined}>
      <div className="mb-1.5 flex items-baseline justify-between gap-3">
        <label
          htmlFor={id}
          className={`font-mono text-ld10 uppercase tracking-ldEyebrow ${
            highContrast ? "text-ld-text2" : "text-ld-rdLabel"
          }`}
        >
          {label}
        </label>
        {labelAside}
      </div>

      {/* The rule lives on this wrapper, not the control, so focus and error
          styling apply uniformly across input / textarea / select. */}
      <div
        className={`border-b transition-colors focus-within:border-ld-accent ${
          error ? "border-ld-danger" : "border-ld-border"
        }`}
      >
        {children}
      </div>

      {error ? (
        <p
          id={`${id}-error`}
          role="alert"
          className="mt-1.5 font-mono text-ld10 uppercase tracking-ldEyebrow text-ld-danger"
        >
          {error}
        </p>
      ) : hint ? (
        <p
          id={`${id}-hint`}
          className={`mt-1.5 text-ld12 ${highContrast ? "text-ld-text2" : "text-ld-rdFaint"}`}
        >
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/** Shared control styling: large value text, transparent, no chrome. */
const CONTROL =
  "w-full min-w-0 bg-transparent px-0 py-2 text-ld17 text-ld-text placeholder:text-ld-rdFaint focus:outline-none disabled:cursor-not-allowed disabled:opacity-50";

export const UnderlinedInput = forwardRef<
  HTMLInputElement,
  Shared & Omit<InputHTMLAttributes<HTMLInputElement>, "id" | "className">
>(function UnderlinedInput(
  { id, label, hint, error, labelAside, highContrast, className, ...rest },
  ref
) {
  return (
    <FieldShell
      id={id}
      label={label}
      hint={hint}
      error={error}
      labelAside={labelAside}
      highContrast={highContrast}
      className={className}
    >
      <input
        ref={ref}
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
        className={CONTROL}
        {...rest}
      />
    </FieldShell>
  );
});

export const UnderlinedTextarea = forwardRef<
  HTMLTextAreaElement,
  Shared & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "id" | "className">
>(function UnderlinedTextarea(
  { id, label, hint, error, labelAside, highContrast, className, ...rest },
  ref
) {
  return (
    <FieldShell
      id={id}
      label={label}
      hint={hint}
      error={error}
      labelAside={labelAside}
      highContrast={highContrast}
      className={className}
    >
      <textarea
        ref={ref}
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
        className={`${CONTROL} resize-y leading-relaxed`}
        {...rest}
      />
    </FieldShell>
  );
});

export const UnderlinedSelect = forwardRef<
  HTMLSelectElement,
  Shared & Omit<SelectHTMLAttributes<HTMLSelectElement>, "id" | "className">
>(function UnderlinedSelect(
  { id, label, hint, error, labelAside, highContrast, className, children, ...rest },
  ref
) {
  return (
    <FieldShell
      id={id}
      label={label}
      hint={hint}
      error={error}
      labelAside={labelAside}
      highContrast={highContrast}
      className={className}
    >
      <select
        ref={ref}
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
        className={`${CONTROL} appearance-none`}
        {...rest}
      >
        {children}
      </select>
    </FieldShell>
  );
});
