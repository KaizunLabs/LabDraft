"use client";

import RevealOnScroll from "@/components/RevealOnScroll";

/** Split across the two rows below; order within a row is preserved. */
const ROW_1 = [
  "HTML",
  "CSS",
  "JavaScript",
  "TypeScript",
  "Java",
  "Python",
  "C",
  "C++",
  "C#",
  "SQL",
  "PHP",
  "React",
  "Next.js",
  "Node.js"
];

const ROW_2 = [
  "Express.js",
  "Flask",
  "Django",
  "Spring Boot",
  "Kotlin",
  "Go",
  "Rust",
  "Swift",
  "MySQL",
  "PostgreSQL",
  "MongoDB",
  "SQLite",
  "Tailwind CSS",
  "Bootstrap"
];

/** All technologies together, for the screen-reader-only static list — the
 *  animated rows below are marked aria-hidden since they're a decorative,
 *  duplicated-for-looping presentation of the same information. */
const ALL_TECH = [...ROW_1, ...ROW_2];

function MarqueeRow({ items, direction }: { items: string[]; direction: "left" | "right" }) {
  // Rendered twice back-to-back so a translateX(-50%) loop is seamless
  // regardless of viewport width — the visible seam is just one copy
  // handing off to an identical second copy.
  const doubled = [...items, ...items];

  return (
    <div className="tech-marquee-viewport">
      <div
        className={`tech-marquee-track${direction === "right" ? " tech-marquee-track-reverse" : ""}`}
        aria-hidden="true"
      >
        {doubled.map((tech, i) => (
          <span key={`${tech}-${i}`} className="tech-pill">
            {tech}
          </span>
        ))}
      </div>
    </div>
  );
}

export default function TechMarquee() {
  return (
    <section className="py-16 md:py-24">
      <div className="mx-auto max-w-6xl px-6 text-center">
        <RevealOnScroll>
          <p className="section-kicker">— TECHNOLOGIES</p>
          <h2 className="mt-2 text-[clamp(2rem,4vw,3rem)] font-bold tracking-[-0.02em] text-ld-text">
            Technologies Supported
          </h2>
        </RevealOnScroll>
      </div>

      {/* Static list for assistive tech — the marquee rows are aria-hidden. */}
      <ul className="sr-only">
        {ALL_TECH.map((tech) => (
          <li key={tech}>{tech}</li>
        ))}
      </ul>

      <RevealOnScroll delay={80}>
        <div className="mt-10 space-y-4 md:mt-14 md:space-y-5">
          <MarqueeRow items={ROW_1} direction="left" />
          <MarqueeRow items={ROW_2} direction="right" />
        </div>
      </RevealOnScroll>
    </section>
  );
}
