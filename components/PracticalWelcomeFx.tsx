import type { CSSProperties } from "react";

/**
 * Ambient visuals for the lab manual welcome / "how many practicals" flow.
 * - `page`: diagonal + orbs for {@link PageBackground} (behind content, with stars).
 * - `modal`: fixed full-viewport diagonal only so texture stays visible through the welcome modal.
 */
type Props = { variant?: "page" | "modal" };

const diagonalStyle: CSSProperties = {
  backgroundImage: `repeating-linear-gradient(
    135deg,
    rgba(255,255,255,0.012) 0px,
    rgba(255,255,255,0.012) 1px,
    transparent 1px,
    transparent 48px
  )`
};

export default function PracticalWelcomeFx({ variant = "page" }: Props) {
  if (variant === "modal") {
    return (
      <div
        className="pointer-events-none fixed inset-0 z-[5]"
        style={diagonalStyle}
        aria-hidden
      />
    );
  }

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      <div className="absolute inset-0" style={diagonalStyle} />
      <div className="bg-practical-orb-tl bg-practical-orb-anim-1 absolute left-[-120px] top-[-80px] z-[1] h-[400px] w-[400px] rounded-full blur-[80px]" />
      <div className="bg-practical-orb-br bg-practical-orb-anim-2 absolute bottom-[-100px] right-[-80px] z-[1] h-[350px] w-[350px] rounded-full blur-[70px]" />
      <div className="absolute left-1/2 top-1/2 z-[1] -translate-x-1/2 -translate-y-1/2">
        <div className="bg-practical-orb-c bg-practical-orb-anim-3 h-[500px] w-[500px] rounded-full blur-[90px]" />
      </div>
    </div>
  );
}
