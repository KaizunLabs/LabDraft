import Image from "next/image";

type Props = { className?: string; size?: number };

/**
 * The LabDraft mark, floating continuously with an ambient glow behind it —
 * the "presence" the old dark hero had. Sits on its own transform layer;
 * the float keyframe (and everything else) freezes under prefers-reduced-motion
 * via the global rule in globals.css.
 */
export default function HeroLogoMark({ className = "", size = 280 }: Props) {
  return (
    <div
      className={`pointer-events-none relative flex shrink-0 items-center justify-center ${className}`}
      style={{ width: size, height: size }}
      aria-hidden
    >
      <div className="hero-logo-glow absolute inset-0" />
      <Image
        src="/logo_transparent.png"
        alt=""
        width={size}
        height={size}
        priority
        className="animate-float-logo hero-logo-img relative"
      />
    </div>
  );
}
