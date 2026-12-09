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
  searchParams: searchParamsPromise
}: {
  searchParams: Promise<{ next?: string; notice?: string }>;
}) {
  const searchParams = await searchParamsPromise;
  // Validated here as well as in the form and the callback. Three checks on
  // the same value is not redundancy for its own sake — this one decides a
  // server-side redirect, and it must not be reachable with an external URL.
  const targetPath = searchParams.next && searchParams.next !== "/" ? searchParams.next : "/dashboard";
  const next = safeRedirectPath(targetPath, "/dashboard");

  const user = await getOptionalUser();
  if (user) redirect(next);

  if (process.env.KAIZUN_SSO_ENABLED === "true" && process.env.KAIZUN_CENTRAL_LOGIN === "true") {
    const studio = new URL("/login/", process.env.NODE_ENV === "development" && process.env.KAIZUN_STUDIO_DEV_ORIGIN
      ? process.env.KAIZUN_STUDIO_DEV_ORIGIN : "https://kaizunlabs.co.in");
    studio.searchParams.set("app", "labdraft");
    if (next !== "/dashboard") studio.searchParams.set("next", next);
    if (searchParams.notice !== "kaizun") redirect(studio.href);
    return (
      <main className="page-fade-in mx-auto flex min-h-[80vh] max-w-md flex-col items-center justify-center gap-4 px-6 text-center">
        <h1 className="text-ldTitle font-bold">Sign-in could not complete</h1>
        <p>Try again from Kaizun Labs.</p>
        <a className="underline" href={studio.href}>Return to Kaizun sign-in</a>
      </main>
    );
  }

  return (
    /* Centred card on the shell's textured background — the shell already
       provides the texture, so this only has to centre. */
    <main className="page-fade-in mx-auto flex min-h-[80vh] max-w-md flex-col items-center justify-center px-6 py-12">
      <AuthForm next={next} kaizunSso={process.env.KAIZUN_SSO_ENABLED === "true"} ssoFailed={searchParams.notice === "kaizun"} />
      <p className="mt-6 max-w-sm text-center text-ld12 leading-relaxed text-ld-rdFaint">
        You don&apos;t need an account to use LabDraft — generating practicals, Code Studio and
        exports all work without signing in.
      </p>
    </main>
  );
}
