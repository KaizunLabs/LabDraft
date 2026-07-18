"use client";

import { useEffect, useRef, useState } from "react";
import RevealOnScroll from "@/components/RevealOnScroll";
import { roadmap } from "@/lib/roadmap-data";

function RoadmapModal({ onClose }: { onClose: () => void }) {
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    panelRef.current?.focus();
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="modal-backdrop-ld animate-labdraft-modal-backdrop" onClick={onClose}>
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="roadmap-title"
        className="modal-panel-ld animate-labdraft-modal-panel max-w-lg outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="tag-label">— ROADMAP</p>
            <h2 id="roadmap-title" className="mt-2 text-2xl font-bold tracking-[-0.02em] text-ld-text">
              {roadmap.version}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close roadmap"
            className="shrink-0 rounded-lg border border-ld-border px-2.5 py-1.5 text-sm text-ld-text2 transition-colors hover:border-ld-borderFocus hover:text-ld-text"
          >
            Close
          </button>
        </div>

        <div className="mt-6">
          <div className="mb-2 text-sm font-semibold text-ld-text">Latest update</div>
          <ul className="space-y-2">
            {roadmap.latestUpdates.map((item) => (
              <li key={item} className="flex items-start gap-2 text-sm text-ld-text2">
                <span className="mt-0.5 text-ld-secondary">✓</span>
                {item}
              </li>
            ))}
          </ul>
        </div>

        <div className="mt-6">
          <div className="mb-2 text-sm font-semibold text-ld-text">Coming soon</div>
          <ul className="space-y-2">
            {roadmap.comingSoon.map((item) => (
              <li key={item} className="flex items-start gap-2 text-sm text-ld-text2">
                <span className="mt-0.5 text-ld-muted">•</span>
                {item}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

export default function RoadmapSection() {
  const [open, setOpen] = useState(false);

  return (
    <section className="mx-auto max-w-6xl px-6 pb-16 md:pb-24">
      <RevealOnScroll>
        <article className="card-ld card-ld-static mx-auto max-w-2xl p-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="section-kicker mb-1">— WHAT&apos;S NEW</p>
              <h3 className="text-lg font-bold tracking-[-0.02em] text-ld-text">{roadmap.version}</h3>
            </div>
            <button type="button" onClick={() => setOpen(true)} className="btn-ld-ghost !px-4 !py-2 !text-sm">
              View Full Roadmap
            </button>
          </div>

          <div className="mt-6 grid gap-6 sm:grid-cols-2">
            <div>
              <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-ld-text2">
                Latest update
              </div>
              <ul className="space-y-1.5">
                {roadmap.latestUpdates.map((item) => (
                  <li key={item} className="flex items-start gap-2 text-sm text-ld-text2">
                    <span className="mt-0.5 text-ld-secondary">✓</span>
                    {item}
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-ld-text2">
                Coming soon
              </div>
              <ul className="space-y-1.5">
                {roadmap.comingSoon.map((item) => (
                  <li key={item} className="flex items-start gap-2 text-sm text-ld-text2">
                    <span className="mt-0.5 text-ld-muted">•</span>
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </article>
      </RevealOnScroll>

      {open ? <RoadmapModal onClose={() => setOpen(false)} /> : null}
    </section>
  );
}
