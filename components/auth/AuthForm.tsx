"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

import { createClient } from "@/lib/supabase/client";
import { safeRedirectPath } from "@/lib/supabase/safe-redirect";

/**
 * The sign-in / sign-up surface.
 *
 * Four methods, one form: Google, GitHub, email + password, and magic link.
 * Sign-in and sign-up share a component rather than living on two routes
 * because they differ by one field and one API call — splitting them
 * duplicates the provider buttons, the error handling and the redirect
 * plumbing, which is how the two drift apart.
 *
 * This component holds no authority. It renders what the browser client
 * believes and calls Supabase; every protected action is re-checked
 * server-side against auth.getUser() (lib/supabase/session.ts). Nothing here
 * decides access.
 *
 * Feature gating is deliberately absent (Phase 4 scope): signing in currently
 * changes nothing about what the app allows. Quotas and tiers arrive in a
 * later phase.
 */

type Mode = "signin" | "signup";
type Notice = { kind: "error" | "success"; message: string } | null;

const GENERIC_AUTH_ERROR = "Could not complete that request. Please try again.";

export default function AuthForm({ next }: { next?: string }) {
  const router = useRouter();

  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice>(null);

  // Constructing the client throws when Supabase is unconfigured. Catching it
  // renders an honest disabled state instead of a crashed page — and the rest
  // of LabDraft keeps working without an account either way.
  const supabase = useMemo(() => {
    try {
      return createClient();
    } catch {
      return null;
    }
  }, []);

  // The post-login destination is attacker-controllable, so it goes through
  // the same validator the server callback uses before it is ever placed in a
  // redirect URL.
  const safeNext = safeRedirectPath(next);

  const callbackUrl = (target = safeNext) =>
    `${window.location.origin}/auth/callback?next=${encodeURIComponent(target)}`;

  const busy = pending !== null;

  async function signInWithProvider(provider: "google" | "github") {
    if (!supabase) return;
    setNotice(null);
    setPending(provider);

    const { error } = await supabase.auth.signInWithOAuth({
      provider,
      options: { redirectTo: callbackUrl() }
    });

    // On success the browser navigates away, so this only runs on failure.
    if (error) {
      setPending(null);
      setNotice({ kind: "error", message: GENERIC_AUTH_ERROR });
    }
  }

  async function handlePasswordSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase) return;
    setNotice(null);
    setPending("password");

    if (mode === "signup") {
      const { error } = await supabase.auth.signUp({
        email,
        password,
        options: { emailRedirectTo: callbackUrl() }
      });
      setPending(null);

      if (error) {
        setNotice({ kind: "error", message: error.message });
        return;
      }
      // Deliberately worded so it reads identically whether or not the
      // address was already registered — otherwise this form becomes an
      // account-existence oracle.
      setNotice({
        kind: "success",
        message: "Check your email for a confirmation link to finish setting up your account."
      });
      return;
    }

    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setPending(null);

    if (error) {
      // Supabase already returns a deliberately vague "Invalid login
      // credentials" here, which is the right behaviour — it does not reveal
      // whether the account exists.
      setNotice({ kind: "error", message: error.message });
      return;
    }

    // The session now lives in cookies. router.refresh() re-runs Server
    // Components so they see it; without it the navbar would keep rendering
    // the signed-out state until a hard reload.
    router.refresh();
    router.push(safeNext);
  }

  async function handleMagicLink() {
    if (!supabase) return;
    if (!email.trim()) {
      setNotice({ kind: "error", message: "Enter your email address first." });
      return;
    }
    setNotice(null);
    setPending("magiclink");

    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: callbackUrl() }
    });
    setPending(null);

    if (error) {
      setNotice({ kind: "error", message: GENERIC_AUTH_ERROR });
      return;
    }
    setNotice({
      kind: "success",
      message: "Check your email — we've sent you a sign-in link."
    });
  }

  if (!supabase) {
    return (
      <div className="card-ld w-full max-w-md p-6 text-center">
        <h2 className="text-lg font-bold text-ld-text">Accounts aren&apos;t available</h2>
        <p className="mt-2 text-sm leading-relaxed text-ld-text2">
          Sign-in isn&apos;t configured on this deployment. Everything else still works —
          generating practicals, Code Studio and exports don&apos;t need an account.
        </p>
        <Link href="/" className="btn-ld-ghost mt-6 inline-flex">
          Back to home
        </Link>
      </div>
    );
  }

  return (
    <div className="card-ld w-full max-w-md p-6 sm:p-8">
      <p className="section-kicker">— {mode === "signin" ? "Sign in" : "Create account"}</p>
      <h1 className="mt-2 text-2xl font-bold tracking-tight text-ld-text">
        {mode === "signin" ? "Welcome back" : "Get started"}
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-ld-text2">
        {mode === "signin"
          ? "Sign in to save your practicals and sync them across devices."
          : "Create an account to save practicals, keep a history and mark favorites."}
      </p>

      {/* ── OAuth ─────────────────────────────────────────────────────── */}
      <div className="mt-6 grid gap-2">
        <button
          type="button"
          onClick={() => signInWithProvider("google")}
          disabled={busy}
          className="btn-ld-ghost flex w-full items-center justify-center gap-3 disabled:opacity-60"
        >
          <GoogleIcon />
          {pending === "google" ? "Redirecting…" : "Continue with Google"}
        </button>
        <button
          type="button"
          onClick={() => signInWithProvider("github")}
          disabled={busy}
          className="btn-ld-ghost flex w-full items-center justify-center gap-3 disabled:opacity-60"
        >
          <GitHubIcon />
          {pending === "github" ? "Redirecting…" : "Continue with GitHub"}
        </button>
      </div>

      <div className="my-6 flex items-center gap-3" aria-hidden="true">
        <span className="h-px flex-1 bg-current opacity-15" />
        <span className="text-xs uppercase tracking-widest text-ld-text2">or</span>
        <span className="h-px flex-1 bg-current opacity-15" />
      </div>

      {/* ── Email + password ──────────────────────────────────────────── */}
      <form onSubmit={handlePasswordSubmit} className="grid gap-3">
        <div className="grid gap-1.5">
          <label htmlFor="auth-email" className="text-sm font-medium text-ld-text">
            Email
          </label>
          <input
            id="auth-email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="input-ld"
            placeholder="you@college.edu"
          />
        </div>

        <div className="grid gap-1.5">
          <label htmlFor="auth-password" className="text-sm font-medium text-ld-text">
            Password
          </label>
          <input
            id="auth-password"
            type="password"
            required
            minLength={8}
            // Tells password managers whether to offer a saved credential or
            // to generate a new one. Getting this wrong is a common reason
            // sign-up flows fight with password managers.
            autoComplete={mode === "signin" ? "current-password" : "new-password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="input-ld"
            placeholder={mode === "signup" ? "At least 8 characters" : "••••••••"}
          />
        </div>

        <button type="submit" disabled={busy} className="btn-ld-primary mt-2 w-full disabled:opacity-60">
          {pending === "password"
            ? "Working…"
            : mode === "signin"
              ? "Sign in"
              : "Create account"}
        </button>
      </form>

      {/* ── Magic link ────────────────────────────────────────────────── */}
      <button
        type="button"
        onClick={handleMagicLink}
        disabled={busy}
        className="mt-3 w-full text-sm text-ld-text2 underline underline-offset-4 hover:text-ld-text disabled:opacity-60"
      >
        {pending === "magiclink" ? "Sending…" : "Email me a sign-in link instead"}
      </button>

      {notice && (
        <p
          // aria-live so screen readers announce the result of an async
          // action that produces no visual focus change.
          role="status"
          aria-live="polite"
          className={`mt-4 rounded-lg px-3 py-2 text-sm leading-relaxed ${
            notice.kind === "error"
              ? "bg-red-500/10 text-red-600 dark:text-red-400"
              : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
          }`}
        >
          {notice.message}
        </p>
      )}

      <p className="mt-6 text-center text-sm text-ld-text2">
        {mode === "signin" ? "Don't have an account?" : "Already have an account?"}{" "}
        <button
          type="button"
          onClick={() => {
            setMode(mode === "signin" ? "signup" : "signin");
            setNotice(null);
          }}
          className="font-medium text-ld-text underline underline-offset-4"
        >
          {mode === "signin" ? "Create one" : "Sign in"}
        </button>
      </p>
    </div>
  );
}

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.6 5.6 0 0 1-2.4 3.7v3h3.9c2.3-2.1 3.5-5.2 3.5-8.9z" />
      <path fill="#34A853" d="M12 24c3.2 0 5.9-1.1 7.9-2.9l-3.9-3c-1.1.7-2.4 1.2-4 1.2-3.1 0-5.7-2.1-6.6-4.9H1.4v3.1A12 12 0 0 0 12 24z" />
      <path fill="#FBBC05" d="M5.4 14.4a7.2 7.2 0 0 1 0-4.6V6.7H1.4a12 12 0 0 0 0 10.8l4-3.1z" />
      <path fill="#EA4335" d="M12 4.8c1.8 0 3.4.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.4 6.7l4 3.1C6.3 6.9 8.9 4.8 12 4.8z" />
    </svg>
  );
}

function GitHubIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 .5a12 12 0 0 0-3.8 23.4c.6.1.8-.3.8-.6v-2c-3.3.7-4-1.6-4-1.6-.6-1.4-1.4-1.8-1.4-1.8-1.1-.7.1-.7.1-.7 1.2.1 1.9 1.2 1.9 1.2 1.1 1.9 2.9 1.3 3.6 1 .1-.8.4-1.3.8-1.6-2.7-.3-5.5-1.3-5.5-5.9 0-1.3.5-2.4 1.2-3.2-.1-.3-.5-1.5.1-3.2 0 0 1-.3 3.3 1.2a11.5 11.5 0 0 1 6 0C17.3 4.7 18.3 5 18.3 5c.6 1.7.2 2.9.1 3.2.8.8 1.2 1.9 1.2 3.2 0 4.6-2.8 5.6-5.5 5.9.4.4.8 1.1.8 2.2v3.3c0 .3.2.7.8.6A12 12 0 0 0 12 .5z" />
    </svg>
  );
}
