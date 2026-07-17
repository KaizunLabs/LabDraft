"use client";

import { useEffect, useRef, useState } from "react";
import RevealOnScroll from "@/components/RevealOnScroll";
import {
  easeOutCubic,
  formatStatNumber
} from "@/lib/labdraft-stats";

const DURATION_MS = 1500;

type StatDef =
  | { key: string; label: string; kind: "number"; getValue: () => number; format?: (n: number) => string }
  | { key: string; label: string; kind: "static"; display: string };

const stats: StatDef[] = [
  {
    key: "formats",
    label: "Output Formats",
    kind: "number",
    getValue: () => 3,
    format: () => "3"
  },
  {
    key: "technologies",
    label: "Technologies Supported",
    kind: "number",
    getValue: () => 20,
    format: (n) => `${n}+`
  },
  {
    key: "instant",
    label: "AI-Powered Generation",
    kind: "static",
    display: "Instant"
  }
];

function useCountUp(target: number, active: boolean, format: (n: number) => string) {
  const [display, setDisplay] = useState(format(0));

  useEffect(() => {
    if (!active) {
      setDisplay(format(0));
      return;
    }

    let raf = 0;
    const start = performance.now();

    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / DURATION_MS);
      const eased = easeOutCubic(t);
      setDisplay(format(Math.round(target * eased)));
      if (t < 1) raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [active, target, format]);

  return display;
}

function StatItem({ stat, active }: { stat: StatDef; active: boolean }) {
  const isNumber = stat.kind === "number";
  const format = isNumber ? stat.format ?? formatStatNumber : formatStatNumber;
  const target = isNumber ? stat.getValue() : 0;
  // Always called (rules-of-hooks) — its output is only used for numeric stats.
  const counted = useCountUp(target, active && isNumber, format);
  const display = isNumber ? counted : stat.display;

  return (
    <div className="text-center">
      <div className="font-display text-[clamp(2.5rem,5vw,3.5rem)] font-extrabold tracking-tight text-ld-text">
        {display}
      </div>
      <div className="tag-label mt-3 block text-center">{stat.label}</div>
    </div>
  );
}

export default function StatsSection() {
  const sectionRef = useRef<HTMLElement>(null);
  const [active, setActive] = useState(false);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;

    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setActive(true);
          io.disconnect();
        }
      },
      { threshold: 0.35 }
    );

    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <section ref={sectionRef} className="mx-auto max-w-6xl px-6 py-16 md:py-24">
      <RevealOnScroll>
        <p className="section-kicker">— BY THE NUMBERS</p>
        <div className="mt-4 grid gap-12 border-y border-ld-border py-16 sm:grid-cols-3 sm:gap-6 sm:py-20">
          {stats.map((stat, i) => (
            <div key={stat.key} style={{ transitionDelay: `${i * 80}ms` }}>
              <StatItem stat={stat} active={active} />
            </div>
          ))}
        </div>
      </RevealOnScroll>
    </section>
  );
}
