import type { Metadata } from "next";
import MainNavbar from "@/components/MainNavbar";
import PageBackground from "@/components/PageBackground";
import RevealOnScroll from "@/components/RevealOnScroll";
import {
  CURRENT_VERSION,
  RELEASES,
  ROADMAP_STATUS_LABEL,
  ROADMAP_STATUS_ORDER,
  roadmapByStatus,
  type RoadmapStatus
} from "@/lib/release-notes";
import { SITE_NAME } from "@/lib/site-config";

export const metadata: Metadata = {
  title: "Changelog",
  description: `Every release of ${SITE_NAME}, and what's coming next.`,
  alternates: { canonical: "/changelog" }
};

/** Editorial date, e.g. "Jul 24, 2026". Null dates (pre-tracking) render blank. */
function formatDate(iso: string | null): string {
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  const month = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][m - 1];
  return `${month} ${d}, ${y}`;
}

function StatusDot({ status }: { status: RoadmapStatus }) {
  if (status === "completed") {
    return (
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden className="shrink-0 text-ld-accent">
        <circle cx="8" cy="8" r="7" fill="rgb(var(--ld-accent) / 0.14)" />
        <path
          d="M4.5 8.2L6.8 10.5L11.5 5.5"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (status === "in-progress") {
    return (
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden className="shrink-0 text-ld-accent">
        <circle cx="8" cy="8" r="7" stroke="currentColor" strokeWidth="1.4" opacity="0.35" />
        <path d="M8 8 L8 2 A6 6 0 0 1 13.2 5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden className="shrink-0 text-ld-muted">
      <circle cx="8" cy="8" r="6.4" stroke="currentColor" strokeWidth="1.3" strokeDasharray="2.5 2.5" opacity="0.7" />
    </svg>
  );
}

function Roadmap() {
  return (
    <section className="mt-14 md:mt-16">
      <RevealOnScroll>
        <p className="section-kicker">— ROADMAP</p>
        <h2 className="mt-2 text-2xl font-bold tracking-[-0.02em] text-ld-text sm:text-3xl">Where LabDraft is going</h2>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-ld-text2">
          A living view of what&rsquo;s shipped, what&rsquo;s underway, and what&rsquo;s planned. Priorities shift; this is
          direction, not a promise of dates.
        </p>
      </RevealOnScroll>

      <div className="mt-8 grid gap-4 md:grid-cols-3">
        {ROADMAP_STATUS_ORDER.map((status, col) => {
          const items = roadmapByStatus(status);
          return (
            <RevealOnScroll key={status} delay={col * 70}>
              <div className="roadmap-column" data-status={status}>
                <div className="roadmap-column-head">
                  <span className="roadmap-badge">{ROADMAP_STATUS_LABEL[status]}</span>
                  <span className="text-xs font-medium text-ld-muted">{items.length}</span>
                </div>
                <ul className="mt-3 space-y-2.5">
                  {items.map((item) => (
                    <li key={item.title} className="roadmap-item">
                      <StatusDot status={status} />
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-ld-text">{item.title}</span>
                        {item.description ? (
                          <span className="mt-0.5 block text-xs leading-relaxed text-ld-text2">
                            {item.description}
                          </span>
                        ) : null}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </RevealOnScroll>
          );
        })}
      </div>
    </section>
  );
}

function Timeline() {
  return (
    <section className="mt-16 md:mt-20">
      <RevealOnScroll>
        <p className="section-kicker">— RELEASES</p>
        <h2 className="mt-2 text-2xl font-bold tracking-[-0.02em] text-ld-text sm:text-3xl">Release history</h2>
      </RevealOnScroll>

      <ol className="changelog-timeline mt-8">
        {RELEASES.map((release, i) => {
          const isCurrent = release.version === CURRENT_VERSION;
          return (
            <li key={release.version} className="changelog-entry">
              <span className="changelog-rail" aria-hidden>
                <span className={`changelog-node${isCurrent ? " changelog-node-current" : ""}`} />
              </span>
              <RevealOnScroll delay={Math.min(i, 4) * 60} className="changelog-body">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                  <span className="changelog-version">v{release.version}</span>
                  {isCurrent ? <span className="changelog-current-badge">Current</span> : null}
                  {release.date ? <time className="changelog-date">{formatDate(release.date)}</time> : null}
                </div>
                <h3 className="mt-1.5 text-lg font-bold tracking-[-0.01em] text-ld-text">{release.title}</h3>
                <ul className="mt-3 space-y-1.5">
                  {release.highlights.map((line) => (
                    <li key={line} className="changelog-highlight">
                      <span className="changelog-highlight-mark" aria-hidden />
                      <span className="text-sm leading-relaxed text-ld-text2">{line}</span>
                    </li>
                  ))}
                </ul>
              </RevealOnScroll>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

export default function ChangelogPage() {
  return (
    <main className="page-fade-in relative min-h-screen bg-ld-bg text-ld-text">
      <PageBackground variant="home" />
      <MainNavbar />

      <div className="relative z-[1] mx-auto max-w-4xl px-6 pb-24 pt-10 md:pt-14">
        <header>
          <p className="section-kicker">— CHANGELOG</p>
          <h1 className="mt-2 text-[clamp(2rem,4vw,3rem)] font-bold tracking-[-0.02em] text-ld-text">
            Product updates
          </h1>
          <p className="mt-3 max-w-2xl text-base leading-[1.7] text-ld-text2">
            How {SITE_NAME} has evolved, release by release — and what&rsquo;s next on the bench.
          </p>
        </header>

        <Roadmap />
        <Timeline />
      </div>
    </main>
  );
}
