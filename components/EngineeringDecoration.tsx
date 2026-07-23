/**
 * Decorative circuit/chip/gear marks for the Programming Lab workflow —
 * the engineering-identity counterpart to LabDecoration's chemistry
 * glassware. Purely ornamental: `aria-hidden`, no layout impact (absolutely
 * positioned by the caller), and drawn in the current `--ld-accent` at very
 * low alpha so it re-tints with the section scope and never competes with
 * content.
 *
 * Kept as line art, mirroring LabDecoration's construction (same viewBox,
 * stroke weights, and ruled measurement tick strip motif) so the two read
 * as one shared decorative grammar with a different subject.
 */
export default function EngineeringDecoration({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 240 200"
      fill="none"
      aria-hidden
      className={className}
      style={{ color: "rgb(var(--ld-accent))" }}
    >
      <g stroke="currentColor" strokeWidth="1.4" opacity="0.5" strokeLinecap="round" strokeLinejoin="round">
        {/* Chip outline with corner pins. */}
        <rect x="90" y="30" width="50" height="50" rx="4" />
        <path
          d="M100 22v8M112 22v8M124 22v8M136 22v8M100 88v8M112 88v8M124 88v8M136 88v8M82 40h8M82 52h8M82 64h8M82 76h8M142 40h8M142 52h8M142 64h8M142 76h8"
          opacity="0.6"
        />

        {/* Circuit trace with via dots. */}
        <path d="M40 30h24v18h20v14" opacity="0.75" />
        <circle cx="64" cy="30" r="2.5" />
        <circle cx="64" cy="48" r="2.5" />
        <circle cx="84" cy="48" r="2.5" />
        <path d="M40 30v-8" opacity="0.6" />
        <circle cx="40" cy="22" r="3" />

        {/* Gear. */}
        <circle cx="190" cy="150" r="14" />
        <circle cx="190" cy="150" r="4" />
        <path
          d="M204 150h6M200 160l4 4M190 164v6M180 160l-4 4M176 150h-6M180 140l-4-4M190 136v-6M200 140l4-4"
          opacity="0.7"
        />

        {/* Ruled measurement tick strip — echoes LabDecoration's registration motif. */}
        <path d="M140 168h72" opacity="0.55" />
        <path d="M150 168v-9M166 168v-6M182 168v-9M198 168v-6" opacity="0.55" />
      </g>
    </svg>
  );
}
