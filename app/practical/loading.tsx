import Eyebrow from "@/components/ui/Eyebrow";
import StageBar from "@/components/ui/StageBar";

/**
 * Route-level loading state for the generator.
 *
 * There was none before, which is a large part of why this route read as
 * broken: `/practical` is the heaviest bundle in the app (~142 kB), and during
 * a navigation — or a dev on-demand compile, which is several seconds — Next
 * rendered nothing at all. The first thing a user saw was a dark field.
 *
 * So this deliberately renders STRUCTURE, not a spinner: the stage bar in its
 * first position and a skeleton of the two-column layout that is about to
 * arrive. The page appears to be assembling rather than hanging, and because
 * the geometry matches the real screen there is no layout jump when it swaps.
 *
 * The pulsing dot is kept as a design element on the eyebrow — it just is not
 * the only thing that renders any more.
 */
export default function GeneratorLoading() {
  return (
    <div className="page-fade-in relative min-h-screen bg-ld-bg text-ld-text">
      <div className="relative z-[1] mx-auto max-w-6xl px-6 py-12 md:py-16">
        <div className="mb-8">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-x-8 gap-y-4">
            <Eyebrow tone="accent" className="inline-flex items-center gap-2">
              <span
                aria-hidden="true"
                className="inline-block h-1.5 w-1.5 animate-btn-pulse rounded-ldPill bg-ld-accent"
              />
              Loading generator
            </Eyebrow>
          </div>
          <StageBar current="details" />
        </div>

        {/* Skeleton of the real two-column split, so the swap does not jump. */}
        <div
          aria-hidden="true"
          className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)] lg:gap-14"
        >
          <div className="min-w-0 space-y-6">
            {[0, 1, 2].map((i) => (
              <div key={i} className="space-y-2">
                <div className="h-2 w-24 rounded-ldXs bg-ld-elevated" />
                <div className="h-9 w-full rounded-ldXs border-b border-ld-border bg-ld-elevated/40" />
              </div>
            ))}
            <div className="h-10 w-40 rounded-ldSm bg-ld-elevated" />
          </div>

          <div className="hidden min-w-0 lg:block">
            <div className="rounded-ldMd bg-ld-paper p-6 sm:p-8">
              <div className="h-2 w-28 rounded-ldXs bg-ld-paperSkeleton" />
              <div className="mt-3 h-5 w-3/4 rounded-ldXs bg-ld-paperSkeleton" />
              <div className="mt-5 space-y-4 border-t border-ld-paperRule/15 pt-5">
                {["94%", "72%", "88%", "61%"].map((w, i) => (
                  <div key={i} className="space-y-1.5">
                    <div className="h-2 w-16 rounded-ldXs bg-ld-paperSkeleton" />
                    <div style={{ width: w }} className="h-2 rounded-ldXs bg-ld-paperSkeleton" />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
