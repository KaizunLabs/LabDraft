"use client";

import { useEffect, useRef, useState } from "react";
import RevealOnScroll from "@/components/RevealOnScroll";
import Eyebrow from "@/components/ui/Eyebrow";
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
    <div className="min-w-0">
      <div className="font-display text-ldDisplay font-extrabold tabular-nums text-ld-text">
        {display}
      </div>
      <Eyebrow as="div" className="mt-3">
        {stat.label}
      </Eyebrow>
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
        <Eyebrow>By the numbers</Eyebrow>
        {/* Hairline dividers between figures, matching the dashboard's stat
            row — the same treatment for the same kind of content. */}
        <div className="mt-4 grid gap-12 border-y border-ld-border py-16 sm:grid-cols-3 sm:gap-0 sm:py-20">
          {stats.map((stat, i) => (
            <div
              key={stat.key}
              style={{ transitionDelay: `${i * 80}ms` }}
              className={`min-w-0 sm:px-8 ${i > 0 ? "sm:border-l sm:border-ld-border" : "sm:pl-0"}`}
            >
              <StatItem stat={stat} active={active} />
            </div>
          ))}
        </div>
      </RevealOnScroll>
    </section>
  );
}
