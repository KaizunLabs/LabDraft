"use client";

import FluidTabs from "@/components/FluidTabs";
import GlassSelect from "@/components/GlassSelect";
import {
  ENVIRONMENT_LABELS,
  isTerminalEnvironment,
  PRACTICAL_ENVIRONMENTS,
  resolveEffectiveEnvironment,
  TERMINAL_OS_LABELS,
  TERMINAL_OS_OPTIONS,
  type PracticalEnvironment,
  type TerminalOs
} from "@/lib/ai-types";

const ENVIRONMENT_OPTIONS = PRACTICAL_ENVIRONMENTS.map((env) => ({
  value: env,
  label: ENVIRONMENT_LABELS[env]
}));

const OS_OPTIONS = TERMINAL_OS_OPTIONS.map((os) => ({
  value: os,
  label: TERMINAL_OS_LABELS[os]
}));

/**
 * Environment/context selector alongside the language picker. "Auto-detect"
 * (the default) infers from the language field — nothing changes for anyone
 * who never touches this control. Terminal/Shell selections make the Output
 * section render as a realistic run-command session instead of a single
 * Code + Output pair (see lib/ai-types.ts's resolveEffectiveEnvironment).
 */
export default function EnvironmentField({
  value,
  onChange,
  idPrefix = "environment",
  /** Optional: omit both to keep the plain Environment field with no OS
   *  sub-control, which is what callers that predate the option do. */
  os,
  onOsChange,
  /** Needed only to resolve "auto" — the sub-control appears when the
   *  EFFECTIVE environment is a terminal, not just an explicit one. */
  language = "",
  subject
}: {
  value: PracticalEnvironment;
  onChange: (next: PracticalEnvironment) => void;
  idPrefix?: string;
  os?: TerminalOs;
  onOsChange?: (next: TerminalOs) => void;
  language?: string;
  subject?: string;
}) {
  // Only meaningful for a terminal practical, so it stays out of the way
  // entirely for an IDE one rather than sitting there permanently disabled.
  const showOs =
    os !== undefined &&
    onOsChange !== undefined &&
    isTerminalEnvironment(resolveEffectiveEnvironment(value, language, subject));

  return (
    <div className="block">
      <div className="mb-1 text-sm font-medium text-ld-text2">Environment</div>
      <GlassSelect
        id={`${idPrefix}-select`}
        ariaLabel="Environment"
        value={value}
        onChange={(v) => onChange(v as PracticalEnvironment)}
        options={ENVIRONMENT_OPTIONS}
      />
      <p className="mt-1 text-xs text-ld-text2">
        Terminal/Shell renders the Output as a realistic run-command session (with screenshot slots)
        instead of a single code block.
      </p>

      {showOs ? (
        <div className="mt-3">
          <div className="mb-1.5 text-sm font-medium text-ld-text2">Terminal style</div>
          <FluidTabs
            value={os}
            onChange={onOsChange}
            options={OS_OPTIONS}
            ariaLabel="Terminal style"
          />
          <p className="mt-1.5 text-xs text-ld-text2">
            Which desktop the generated terminal figures should look like. Applies to the preview
            and the exported PDF and Word file.
          </p>
        </div>
      ) : null}
    </div>
  );
}
