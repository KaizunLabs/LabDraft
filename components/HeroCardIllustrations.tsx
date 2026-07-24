/**
 * Layered monochrome illustrations for the hero product cards
 * (components/HeroProductCard.tsx). Grayscale at rest — everything here is
 * inert until the ancestor `.hero-product-card` is hovered/focused, at which
 * point the illustration picks up the card's own accent color plus a
 * subtle, GPU-cheap reaction: per-layer parallax (via `data-depth`, driven
 * by HeroProductCard's pointer loop), drifting particles, and a soft
 * lighting sweep. See the "Interactive hero cards" block in app/globals.css
 * for every class/keyframe referenced below.
 *
 * Each illustration is three stacked planes — background (a shared small
 * graph motif, depth 3), midground (a new "floating pane" shape per card,
 * depth 8), foreground (the product's existing motif, depth 14) — plus a
 * handful of particle dots (depth 5) and one CSS-blurred shadow div under
 * the foreground for a touch of premium depth. Hand-drawn line art only, no
 * icon library, consistent with the rest of the app's house SVG style.
 * Any element that gets a `transform` is wrapped in a `<g>`, not applied to
 * a bare `<path>`/`<rect>` — this codebase has already hit and fixed
 * exactly that cross-engine quirk once.
 */

/** Shared background plane: a tiny 4-node graph, reused verbatim across all
 *  three cards as a consistent, low-cost "technical" backdrop. */
function GraphBackdrop() {
  return (
    <g data-depth="3" className="hero-card-plane-bg" opacity="0.22">
      <path
        d="M14 34L30 16L38 32L22 40L14 34"
        stroke="currentColor"
        strokeWidth="1"
        strokeLinejoin="round"
        fill="none"
      />
      <circle cx="14" cy="34" r="1.6" fill="currentColor" />
      <circle cx="30" cy="16" r="1.6" fill="currentColor" />
      <circle cx="38" cy="32" r="1.6" fill="currentColor" />
      <circle cx="22" cy="40" r="1.6" fill="currentColor" />
    </g>
  );
}

/** Programming Lab — a floating editor pane behind eased-apart code
 *  brackets with a blinking cursor. */
export function ProgrammingIllustration({ className = "" }: { className?: string }) {
  return (
    <>
      <div className="hero-card-shadow" style={{ left: "63%", top: "82%", width: "34%" }} />
      {/* The stage is 16:9 while this art is 4:3 — "slice" fills the stage
          edge to edge (cropping a few units of empty margin) instead of
          letterboxing the drawing inside it. */}
      <svg
        viewBox="0 0 160 120"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
        aria-hidden
        className={`hero-card-illustration ${className}`}
      >
        <GraphBackdrop />

        <g data-depth="8" className="hero-card-plane-mid" opacity="0.5">
          <rect x="58" y="20" width="86" height="62" rx="10" stroke="currentColor" strokeWidth="1.3" />
          <path d="M58 32h86" stroke="currentColor" strokeWidth="1" opacity="0.6" />
          <circle cx="66" cy="26" r="1.6" fill="currentColor" opacity="0.7" />
          <circle cx="74" cy="26" r="1.6" fill="currentColor" opacity="0.7" />
          <circle cx="82" cy="26" r="1.6" fill="currentColor" opacity="0.7" />
          <path d="M68 44h40M68 54h24" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" opacity="0.55" />
        </g>

        <g data-depth="14" className="hero-card-plane-fg">
          <g className="hero-card-bracket-left">
            <path
              d="M92 80l-9 12 9 12"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
          <g className="hero-card-bracket-right">
            <path
              d="M110 80l9 12-9 12"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
          <rect className="hero-card-cursor" x="99.5" y="86" width="3" height="14" rx="1.5" fill="currentColor" />
        </g>

        <g data-depth="5" className="hero-card-plane-particles">
          <circle className="hero-card-particle" cx="132" cy="38" r="1.1" fill="currentColor" />
          <circle className="hero-card-particle hero-card-particle-d1" cx="140" cy="52" r="0.9" fill="currentColor" />
          <circle className="hero-card-particle hero-card-particle-d2" cx="54" cy="88" r="1" fill="currentColor" />
        </g>
      </svg>
    </>
  );
}

/** General Practical — a display shelf behind a slowly rotating atom and a
 *  softly bubbling flask. */
export function GeneralIllustration({ className = "" }: { className?: string }) {
  return (
    <>
      <div className="hero-card-shadow" style={{ left: "64%", top: "80%", width: "32%" }} />
      {/* The stage is 16:9 while this art is 4:3 — "slice" fills the stage
          edge to edge (cropping a few units of empty margin) instead of
          letterboxing the drawing inside it. */}
      <svg
        viewBox="0 0 160 120"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
        aria-hidden
        className={`hero-card-illustration ${className}`}
      >
        <GraphBackdrop />

        <g data-depth="8" className="hero-card-plane-mid" opacity="0.4">
          <rect x="72" y="28" width="60" height="70" rx="16" stroke="currentColor" strokeWidth="1.2" />
        </g>

        <g data-depth="14" className="hero-card-plane-fg">
          <g className="hero-card-atom" style={{ transformOrigin: "42px 62px" }}>
            <ellipse cx="42" cy="62" rx="15" ry="6" stroke="currentColor" strokeWidth="1.4" />
            <ellipse cx="42" cy="62" rx="15" ry="6" stroke="currentColor" strokeWidth="1.4" transform="rotate(60 42 62)" />
            <ellipse cx="42" cy="62" rx="15" ry="6" stroke="currentColor" strokeWidth="1.4" transform="rotate(120 42 62)" />
            <circle cx="42" cy="62" r="2.6" fill="currentColor" />
          </g>
          <path
            d="M98 34h8M99.5 34v7l-6 10a2 2 0 001.7 3h11.6a2 2 0 001.7-3l-6-10v-7"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle className="hero-card-bubble" cx="101" cy="58" r="1.6" fill="currentColor" />
          <circle className="hero-card-bubble hero-card-bubble-delay" cx="106" cy="53" r="1.1" fill="currentColor" />
        </g>

        <g data-depth="5" className="hero-card-plane-particles">
          <circle className="hero-card-particle" cx="20" cy="42" r="1" fill="currentColor" />
          <circle className="hero-card-particle hero-card-particle-d1" cx="56" cy="90" r="0.9" fill="currentColor" />
          <circle className="hero-card-particle hero-card-particle-d2" cx="138" cy="40" r="0.9" fill="currentColor" />
        </g>
      </svg>
    </>
  );
}

/** Code Studio — a floating terminal window with a prompt, blinking cursor,
 *  and a three-dot typing indicator. */
export function CodeStudioIllustration({ className = "" }: { className?: string }) {
  return (
    <>
      <div className="hero-card-shadow" style={{ left: "62%", top: "80%", width: "36%" }} />
      {/* The stage is 16:9 while this art is 4:3 — "slice" fills the stage
          edge to edge (cropping a few units of empty margin) instead of
          letterboxing the drawing inside it. */}
      <svg
        viewBox="0 0 160 120"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
        aria-hidden
        className={`hero-card-illustration ${className}`}
      >
        <GraphBackdrop />

        <g data-depth="8" className="hero-card-plane-mid" opacity="0.5">
          <rect x="54" y="24" width="90" height="58" rx="8" stroke="currentColor" strokeWidth="1.3" />
          <path d="M54 36h90" stroke="currentColor" strokeWidth="1" opacity="0.6" />
          <circle cx="62" cy="30" r="1.6" fill="currentColor" opacity="0.7" />
          <circle cx="70" cy="30" r="1.6" fill="currentColor" opacity="0.7" />
          <circle cx="78" cy="30" r="1.6" fill="currentColor" opacity="0.7" />
        </g>

        <g data-depth="14" className="hero-card-plane-fg">
          <path
            d="M66 50l6 8-6 8"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <rect className="hero-card-cursor" x="76" y="54" width="3" height="8" rx="1.5" fill="currentColor" />
          <circle className="hero-card-typing-dot" cx="100" cy="58" r="1.8" fill="currentColor" />
          <circle className="hero-card-typing-dot hero-card-typing-dot-delay-1" cx="108" cy="58" r="1.8" fill="currentColor" />
          <circle className="hero-card-typing-dot hero-card-typing-dot-delay-2" cx="116" cy="58" r="1.8" fill="currentColor" />
        </g>

        <g data-depth="5" className="hero-card-plane-particles">
          <circle className="hero-card-particle" cx="28" cy="88" r="1" fill="currentColor" />
          <circle className="hero-card-particle hero-card-particle-d1" cx="140" cy="90" r="0.9" fill="currentColor" />
          <circle className="hero-card-particle hero-card-particle-d2" cx="24" cy="30" r="0.8" fill="currentColor" />
        </g>
      </svg>
    </>
  );
}
