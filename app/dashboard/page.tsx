import Link from "next/link";
import { redirect } from "next/navigation";

import AccountSummary from "@/components/dashboard/AccountSummary";
import ActivityFeed from "@/components/dashboard/ActivityFeed";
import PracticalList from "@/components/dashboard/PracticalList";
import StatRow from "@/components/dashboard/StatRow";
import Eyebrow from "@/components/ui/Eyebrow";
import ButtonLink from "@/components/ui/ButtonLink";
import { canViewHistory } from "@/lib/auth/capabilities";
import { getViewer } from "@/lib/auth/viewer";
import { getDashboardSummary } from "@/lib/dashboard/summary";

/**
 * The signed-in dashboard.
 *
 * ## Why this is a Server Component
 *
 * Every section renders from data fetched on the server in one concurrent
 * pass (lib/dashboard/summary.ts), and every child is a Server Component too.
 * The result is a dashboard that ships essentially no JavaScript: the Supabase
 * client, the auth helpers and the query layer all stay on the server.
 *
 * The alternative — a client component fetching from /api/v1/practicals on
 * mount — would put the ~68 kB Supabase library into this route's bundle,
 * add a round trip after paint, and show a loading skeleton for data the
 * server already had.
 *
 * ## Authorization
 *
 * `getViewer()` + `canViewHistory()`. No role comparison anywhere in the
 * dashboard tree (requirement 8). This check is a convenience so signed-out
 * visitors get a redirect rather than an empty page — RLS is the real control
 * underneath, and every query would return zero rows regardless.
 */

export const dynamic = "force-dynamic";

/**
 * A titled block. Hairline rule under the heading rather than a card border —
 * the reference builds the dashboard out of rules, not boxes, so four stacked
 * sections read as one page instead of four panels.
 */
function Section({
  title,
  action,
  children
}: {
  title: string;
  action?: { href: string; label: string };
  children: React.ReactNode;
}) {
  return (
    <section className="min-w-0">
      <div className="mb-3 flex items-baseline justify-between gap-4 border-b border-ld-border pb-2">
        <h2 className="font-mono text-ld10 uppercase tracking-ldEyebrow text-ld-rdLabel">
          {title}
        </h2>
        {action && (
          <Link
            href={action.href}
            className="shrink-0 text-ld11 text-ld-text2 underline decoration-ld-border underline-offset-4 transition-colors hover:text-ld-text hover:decoration-ld-accent"
          >
            {action.label}
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

/** "Thursday, 31 July" — fixed locale and UTC so SSR and client agree. */
function formatToday(): string {
  return new Date().toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC"
  });
}

export default async function DashboardPage() {
  const viewer = await getViewer();

  if (!viewer.userId) {
    redirect("/auth/login?next=%2Fdashboard");
  }

  // Routed through the capability layer rather than a tier comparison, so a
  // future tier that loses library access is handled by editing the matrix
  // and nothing else.
  if (!canViewHistory(viewer).allowed) {
    redirect("/");
  }

  const summary = await getDashboardSummary(viewer);

  const firstName = summary.profile.fullName?.split(" ")[0] ?? null;
  const { generationsAvailable, generationsLimit, generationsRemaining, codeStudioLimit, codeStudioRemaining } =
    summary.quota;

  return (
    <>
      

      <main className="page-fade-in mx-auto w-full max-w-6xl px-6 py-10">
        {/* ── Date eyebrow, greeting, primary action ──────────────── */}
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-5">
          <div className="min-w-0">
            <Eyebrow>{formatToday()}</Eyebrow>
            <h1 className="mt-3 font-display text-ldTitle font-bold text-ld-text">
              {firstName ? `Welcome back, ${firstName}` : "Welcome back"}
            </h1>
            <p className="mt-3 text-ld13 leading-relaxed text-ld-text2">
              Your saved practicals, usage and recent account activity.
            </p>
          </div>
          <ButtonLink variant="primary" href="/practical" className="shrink-0">
            New practical
          </ButtonLink>
        </div>

        {summary.degraded && (
          // Honest partial failure rather than a blank section the user has to
          // interpret. Neutral rather than danger-coloured: nothing is broken
          // and no action is required beyond a refresh.
          <p
            role="status"
            className="mt-6 rounded-ldSm border border-ld-border bg-ld-elevated px-3 py-2.5 text-ld12 leading-relaxed text-ld-text2"
          >
            Some parts of your dashboard couldn&apos;t be loaded just now. Try refreshing in a
            moment.
          </p>
        )}

        {/* ── Usage / quota / counts ──────────────────────────────── */}
        <div className="mt-9">
          <StatRow
            stats={[
              {
                label: "Practical generations this month",
                value: summary.generationsThisMonth ?? "—",
                hint:
                  !generationsAvailable ? "Monthly limit unavailable" : generationsLimit === null
                    ? "Unlimited on your plan"
                    : `of ${generationsLimit} per month`
              },
              {
                label: "Remaining this month",
                value: !generationsAvailable ? "—" : generationsRemaining === null ? "Unlimited" : generationsRemaining,
                hint: generationsAvailable && generationsRemaining !== null ? "Resets on the first at 00:00 UTC" : undefined,
                accent: true
              },
              {
                label: "Code Studio runs",
                value: summary.usageAvailable ? summary.usage.codeStudioRuns : "—",
                hint:
                  codeStudioLimit === null
                    ? "Unlimited on your plan"
                    : `of ${codeStudioLimit} per day`
              },
              {
                label: "Generations today",
                value: summary.usageAvailable ? summary.usage.generations : "—",
                hint: "Since midnight UTC"
              },
              {
                label: "Saved practicals",
                value: summary.counts.saved,
                hint: `${summary.counts.favorites} marked favourite`
              }
            ]}
          />
        </div>

        {/* ── Library + account ───────────────────────────────────── */}
        <div className="mt-10 grid gap-10 lg:grid-cols-3 lg:gap-12">
          <div className="grid gap-10 lg:col-span-2">
            <Section
              title="Recent saved practicals"
              action={{ href: "/dashboard/practicals", label: "View all" }}
            >
              <PracticalList
                items={summary.recent}
                emptyTitle="No saved practicals yet"
                emptyHint="Generate a practical, then choose Save to library to keep it across sessions."
                emptyAction={{ href: "/practical", label: "Generate a practical" }}
              />
            </Section>

            <Section
              title="Favourites"
              action={{ href: "/dashboard/practicals?favorites=true", label: "View all" }}
            >
              <PracticalList
                items={summary.favorites}
                emptyTitle="No favourites yet"
                emptyHint="Save a practical to your library, then mark it as a favourite."
              />
            </Section>
          </div>

          <div className="grid gap-10">
            <Section title="Account">
              <AccountSummary viewer={viewer} profile={summary.profile} pdfPlan={summary.accountPlan} />
            </Section>

            <Section title="Recent activity">
              <ActivityFeed entries={summary.activity} />
            </Section>
          </div>
        </div>
      </main>
    </>
  );
}
