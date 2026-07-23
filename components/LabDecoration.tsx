/**
 * Decorative lab glassware / molecule marks for the General Practical
 * workflow. Purely ornamental: `aria-hidden`, no layout impact (absolutely
 * positioned by the caller), and drawn in the current `--ld-accent` at very
 * low alpha so it re-tints with the section scope and never competes with
 * content.
 *
 * Kept as line art rather than filled shapes to match the blueprint/drafting
 * metaphor the rest of the General Practical identity uses.
 */
export default function LabDecoration({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 240 200"
      fill="none"
      aria-hidden
      className={className}
      style={{ color: "rgb(var(--ld-accent))" }}
    >
      <g stroke="currentColor" strokeWidth="1.4" opacity="0.5" strokeLinecap="round" strokeLinejoin="round">
        {/* Conical flask with graduation marks and a liquid line. */}
        <path d="M96 26h26M103 26v22L84 92a10 10 0 0 0 9 15h36a10 10 0 0 0 9-15l-19-44V26" />
        <path d="M88 84h42" opacity="0.75" />
        <path d="M95 72h6M97 62h4" opacity="0.6" />

        {/* Test tube in a stand. */}
        <path d="M166 34h20M170 34v46a10 10 0 0 0 12 0V34" />
        <path d="M170 66h12" opacity="0.75" />

        {/* Molecule: three bonded nodes. */}
        <circle cx="46" cy="140" r="8" />
        <circle cx="86" cy="164" r="8" />
        <circle cx="42" cy="182" r="8" />
        <path d="M53 144l26 16M45 148l-2 26M79 168l-30 12" opacity="0.7" />

        {/* Ruled measurement tick strip — the drafting/registration motif. */}
        <path d="M140 168h72" opacity="0.55" />
        <path d="M150 168v-9M166 168v-6M182 168v-9M198 168v-6" opacity="0.55" />
      </g>
    </svg>
  );
}
