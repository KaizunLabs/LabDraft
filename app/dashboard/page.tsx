import Link from "next/link";
import { redirect } from "next/navigation";

import MainNavbar from "@/components/MainNavbar";
import AccountSummary from "@/components/dashboard/AccountSummary";
import ActivityFeed from "@/components/dashboard/ActivityFeed";
import PracticalList from "@/components/dashboard/PracticalList";
import StatCard from "@/components/dashboard/StatCard";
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
    <section className="card-ld p-5 sm:p-6">
      <div className="mb-3 flex items-baseline justify-between gap-4">
        <h2 className="text-sm font-bold uppercase tracking-widest text-ld-text">{title}</h2>
        {action && (
          <Link
            href={action.href}
            className="text-xs text-ld-text2 underline underline-offset-4 hover:text-ld-text"
          >
            {action.label}
          </Link>
        )}
      </div>
      {children}
    </section>
  );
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
  const { generationsLimit, generationsRemaining, codeStudioLimit, codeStudioRemaining } =
    summary.quota;

  return (
    <>
      <MainNavbar />

      <main className="page-fade-in mx-auto w-full max-w-6xl px-6 py-10">
        {/* ── Welcome ─────────────────────────────────────────────── */}
        <p className="section-kicker">— Dashboard</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-ld-text">
          {firstName ? `Welcome back, ${firstName}` : "Welcome back"}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-ld-text2">
          Your saved practicals, usage and recent account activity.
        </p>

        {summary.degraded && (
          // Honest partial failure rather than a blank section the user has to
          // interpret.
          <p
            role="status"
            className="mt-4 rounded-lg bg-amber-500/10 px-3 py-2 text-sm text-amber-700 dark:text-amber-400"
          >
            Some parts of your dashboard couldn&apos;t be loaded just now. Try refreshing in a
            moment.
          </p>
        )}

        {/* ── Usage / quota / counts ──────────────────────────────── */}
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="Generations today"
            value={summary.usage.generations}
            used={summary.usage.generations}
            limit={generationsLimit}
            hint={
              generationsLimit === null
                ? "Unlimited on your plan"
                : `of ${generationsLimit} per day`
            }
          />
          <StatCard
            label="Remaining today"
            value={generationsRemaining === null ? "Unlimited" : generationsRemaining}
            hint={generationsRemaining === null ? undefined : "Resets at midnight UTC"}
            accent
          />
          <StatCard
            label="Code Studio runs"
            value={summary.usage.codeStudioRuns}
            used={summary.usage.codeStudioRuns}
            limit={codeStudioLimit}
            hint={
              codeStudioLimit === null ? "Unlimited on your plan" : `of ${codeStudioLimit} per day`
            }
          />
          <StatCard
            label="Saved practicals"
            value={summary.counts.saved}
            hint={`${summary.counts.favorites} marked favourite`}
          />
        </div>

        {/* ── Library + account ───────────────────────────────────── */}
        <div className="mt-6 grid gap-6 lg:grid-cols-3">
          <div className="grid gap-6 lg:col-span-2">
            <Section
              title="Recent practicals"
              action={{ href: "/dashboard/practicals", label: "View all" }}
            >
              <PracticalList
                items={summary.recent}
                emptyTitle="Nothing saved yet"
                emptyHint="Generate a practical and save it to build your library."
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
                emptyHint="Star a practical to pin it here for quick access."
              />
            </Section>
          </div>

          <div className="grid gap-6">
            <Section title="Account">
              <AccountSummary viewer={viewer} profile={summary.profile} />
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
