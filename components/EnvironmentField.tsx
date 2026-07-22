"use client";

import GlassSelect from "@/components/GlassSelect";
import { ENVIRONMENT_LABELS, PRACTICAL_ENVIRONMENTS, type PracticalEnvironment } from "@/lib/ai-types";

const ENVIRONMENT_OPTIONS = PRACTICAL_ENVIRONMENTS.map((env) => ({
  value: env,
  label: ENVIRONMENT_LABELS[env]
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
  idPrefix = "environment"
}: {
  value: PracticalEnvironment;
  onChange: (next: PracticalEnvironment) => void;
  idPrefix?: string;
}) {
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
    </div>
  );
}
