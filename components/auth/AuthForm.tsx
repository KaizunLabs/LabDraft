"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { getPublicSupabaseConfig } from "@/lib/supabase/env";
import { safeRedirectPath } from "@/lib/supabase/safe-redirect";
import Eyebrow from "@/components/ui/Eyebrow";
import { Button } from "@/components/ui/Button";
import ButtonLink from "@/components/ui/ButtonLink";
import { UnderlinedInput } from "@/components/ui/UnderlinedField";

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
 * decides access — capability gating lives in lib/auth/capabilities.ts.
 */

type Mode = "signin" | "signup";
type Notice = { kind: "error" | "success"; message: string } | null;

const GENERIC_AUTH_ERROR = "Could not complete that request. Please try again.";

export default function AuthForm({ next, kaizunSso = false, ssoFailed = false }: { next?: string; kaizunSso?: boolean; ssoFailed?: boolean }) {
  const router = useRouter();

  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice>(null);

  const authAvailable = Boolean(getPublicSupabaseConfig());

  async function loadAuthClient() {
    try {
      const { createClient } = await import("@/lib/supabase/client");
      return createClient();
    } catch {
      setPending(null);
      setNotice({ kind: "error", message: GENERIC_AUTH_ERROR });
      return null;
    }
  }

  const targetPath = next && next !== "/" ? next : "/dashboard";
  const safeNext = safeRedirectPath(targetPath, "/dashboard");

  const callbackUrl = (target = safeNext) =>
    `${window.location.origin}/auth/callback?next=${encodeURIComponent(target)}`;

  const busy = pending !== null;

  async function signInWithProvider(provider: "google" | "github") {
    if (!authAvailable) return;
    setNotice(null);
    setPending(provider);
    const supabase = await loadAuthClient();
    if (!supabase) return;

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
    if (!authAvailable) return;
    setNotice(null);
    setPending("password");
    const supabase = await loadAuthClient();
    if (!supabase) return;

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
    if (!authAvailable) return;
    if (!email.trim()) {
      setNotice({ kind: "error", message: "Enter your email address first." });
      return;
    }
    setNotice(null);
    setPending("magiclink");
    const supabase = await loadAuthClient();
    if (!supabase) return;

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

  if (!authAvailable) {
    return (
      <div className="w-full max-w-md rounded-ldLg border border-ld-border bg-ld-surface p-7 text-center shadow-ldSoft">
        <Eyebrow>Unavailable</Eyebrow>
        <h2 className="mt-3 font-display text-ldTitle font-bold text-ld-text">
          Accounts aren&apos;t available
        </h2>
        <p className="mt-3 text-ld13 leading-relaxed text-ld-text2">
          Sign-in isn&apos;t configured on this deployment. Everything else still works —
          generating practicals, Code Studio and exports don&apos;t need an account.
        </p>
        <div className="mt-7 flex justify-center">
          <ButtonLink href="/" variant="secondary">
            Back to home
          </ButtonLink>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-md rounded-ldLg border border-ld-border bg-ld-surface p-7 shadow-ldSoft sm:p-9">
      <Eyebrow>{mode === "signin" ? "Sign in" : "Create account"}</Eyebrow>
      <h1 className="mt-3 font-display text-ldTitle font-bold text-ld-text">
        {mode === "signin" ? "Welcome back" : "Get started"}
      </h1>
      <p className="mt-3 text-ld13 leading-relaxed text-ld-text2">
        {mode === "signin"
          ? "Sign in to save your practicals and sync them across devices."
          : "Create an account to save practicals, keep a history and mark favorites."}
      </p>

      {/* ── OAuth ─────────────────────────────────────────────────────── */}
      <div className="mt-7 grid gap-2">
        {ssoFailed && <p className="text-ld13 text-ld-text2" role="alert">Kaizun sign-in could not start. Try again or choose another sign-in method.</p>}
        {kaizunSso && (
          <a href={`/auth/kaizun?${new URLSearchParams({ next: safeNext })}`} className="flex w-full items-center justify-center gap-3 rounded-ldSm border border-ld-border px-4 py-2.5 text-ld13 text-ld-text transition-colors hover:border-ld-borderFocus hover:bg-ld-elevated">
            Continue with Kaizun Labs
          </a>
        )}
        <button
          type="button"
          onClick={() => signInWithProvider("google")}
          disabled={busy}
          className="flex w-full items-center justify-center gap-3 rounded-ldSm border border-ld-border px-4 py-2.5 text-ld13 text-ld-text transition-colors hover:border-ld-borderFocus hover:bg-ld-elevated disabled:cursor-not-allowed disabled:opacity-50"
        >
          <GoogleIcon />
          {pending === "google" ? "Redirecting…" : "Continue with Google"}
        </button>
        <button
          type="button"
          onClick={() => signInWithProvider("github")}
          disabled={busy}
          className="flex w-full items-center justify-center gap-3 rounded-ldSm border border-ld-border px-4 py-2.5 text-ld13 text-ld-text transition-colors hover:border-ld-borderFocus hover:bg-ld-elevated disabled:cursor-not-allowed disabled:opacity-50"
        >
          <GitHubIcon />
          {pending === "github" ? "Redirecting…" : "Continue with GitHub"}
        </button>
      </div>

      <div className="my-7 flex items-center gap-3" aria-hidden="true">
        <span className="h-px flex-1 bg-ld-border" />
        <span className="font-mono text-ld10 uppercase tracking-ldEyebrow text-ld-rdFaint">or</span>
        <span className="h-px flex-1 bg-ld-border" />
      </div>

      {/* ── Email + password ──────────────────────────────────────────── */}
      <form onSubmit={handlePasswordSubmit} className="grid gap-6">
        <UnderlinedInput
          id="auth-email"
          label="Email"
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@college.edu"
        />

        <UnderlinedInput
          id="auth-password"
          label="Password"
          type="password"
          required
          minLength={8}
          // Tells password managers whether to offer a saved credential or
          // to generate a new one. Getting this wrong is a common reason
          // sign-up flows fight with password managers.
          autoComplete={mode === "signin" ? "current-password" : "new-password"}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder={mode === "signup" ? "At least 8 characters" : "••••••••"}
        />

        <Button
          type="submit"
          variant="primary"
          busy={pending === "password"}
          busyLabel="Working…"
          className="w-full"
        >
          {mode === "signin" ? "Sign in" : "Create account"}
        </Button>
      </form>

      {/* ── Magic link ────────────────────────────────────────────────── */}
      <div className="mt-4 flex justify-center">
        <Button
          type="button"
          variant="secondary"
          onClick={handleMagicLink}
          disabled={busy}
          busy={pending === "magiclink"}
          busyLabel="Sending…"
        >
          Email me a sign-in link instead
        </Button>
      </div>

      {notice && (
        <p
          // aria-live so screen readers announce the result of an async
          // action that produces no visual focus change.
          role="status"
          aria-live="polite"
          className={`mt-5 rounded-ldSm border px-3 py-2.5 text-ld12 leading-relaxed ${
            notice.kind === "error"
              ? "border-ld-danger/30 bg-ld-danger/10 text-ld-danger"
              : "border-ld-success/30 bg-ld-success/10 text-ld-success"
          }`}
        >
          {notice.message}
        </p>
      )}

      <p className="mt-7 text-center text-ld12 text-ld-text2">
        {mode === "signin" ? "Don't have an account?" : "Already have an account?"}{" "}
        <button
          type="button"
          onClick={() => {
            setMode(mode === "signin" ? "signup" : "signin");
            setNotice(null);
          }}
          className="font-medium text-ld-text underline decoration-ld-border underline-offset-4 transition-colors hover:decoration-ld-accent"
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
