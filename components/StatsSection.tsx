"use client";

import { useEffect, useRef, useState } from "react";
import RevealOnScroll from "@/components/RevealOnScroll";
import {
  easeOutCubic,
  formatStatNumber,
  getPracticalsCount,
  getSessionsCount
} from "@/lib/labdraft-stats";

const DURATION_MS = 1500;

type StatDef = {
  key: string;
  label: string;
  getValue: () => number;
  format?: (n: number) => string;
};

const stats: StatDef[] = [
  {
    key: "practicals",
    label: "Practicals Generated",
    getValue: getPracticalsCount
  },
  {
    key: "sessions",
    label: "Sessions",
    getValue: getSessionsCount
  },
  {
    key: "languages",
    label: "Languages Supported",
    getValue: () => 6,
    format: () => "6"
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
  const format = stat.format ?? formatStatNumber;
  const target = stat.getValue();
  const display = useCountUp(target, active, format);

  return (
    <div className="text-center">
      <div className="text-[clamp(2.5rem,5vw,3.5rem)] font-extrabold tracking-tight text-[#e8eaed]">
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
        <div className="mt-4 grid gap-12 border-y border-white/[0.08] py-16 sm:grid-cols-3 sm:gap-6 sm:py-20">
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
