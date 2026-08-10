import type { Metadata } from "next";
import { redirect } from "next/navigation";

import AuthForm from "@/components/auth/AuthForm";
import { getOptionalUser } from "@/lib/supabase/session";
import { safeRedirectPath } from "@/lib/supabase/safe-redirect";

/**
 * Sign-in / sign-up page.
 *
 * A Server Component wrapper so the "already signed in" check happens against
 * a server-validated session (getUser) before anything renders — a
 * client-side check would flash the form to a signed-in user and could be
 * defeated by editing local state.
 *
 * Deliberately not indexed: a login page in search results is noise, and it
 * carries a `next` parameter that has no business being crawled.
 */

export const metadata: Metadata = {
  title: "Sign in",
  description: "Sign in to LabDraft to save practicals, keep a history and mark favorites.",
  robots: { index: false, follow: false }
};

// getOptionalUser reads cookies, so this cannot be statically rendered.
export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams
}: {
  searchParams: { next?: string };
}) {
  // Validated here as well as in the form and the callback. Three checks on
  // the same value is not redundancy for its own sake — this one decides a
  // server-side redirect, and it must not be reachable with an external URL.
  const targetPath = searchParams.next && searchParams.next !== "/" ? searchParams.next : "/dashboard";
  const next = safeRedirectPath(targetPath, "/dashboard");

  const user = await getOptionalUser();
  if (user) redirect(next);

  return (
    /* Centred card on the shell's textured background — the shell already
       provides the texture, so this only has to centre. */
    <main className="page-fade-in mx-auto flex min-h-[80vh] max-w-md flex-col items-center justify-center px-6 py-12">
      <div className="mb-6 w-full rounded-ldSm border border-ld-border bg-ld-surface p-4 text-center">
        <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-ld-accent">
          [ COMING SOON ]
        </span>
        <p className="mt-1 text-ld13 font-medium text-ld-text">
          Accounts &amp; Cloud Sync
        </p>
        <p className="mt-1 text-ld12 text-ld-text2 leading-relaxed">
          Public user accounts and cloud library persistence are currently in active development.
        </p>
      </div>

      <AuthForm next={next} />
      <p className="mt-6 max-w-sm text-center text-ld12 leading-relaxed text-ld-rdFaint">
        You don&apos;t need an account to use LabDraft — generating practicals, Code Studio and
        exports all work without signing in.
      </p>
    </main>
  );
}
