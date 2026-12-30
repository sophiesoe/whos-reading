"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createBrowserClient } from "@supabase/ssr";

export function AuthForm({ mode }: { mode: "sign-in" | "sign-up" }) {
  const router = useRouter();
  const params = useSearchParams();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(() => params.get("error") ?? "");
  const isSignup = mode === "sign-up";

  function client() {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if (!url || !key) throw new Error("Supabase is not configured yet. Add the project URL and publishable key.");
    return createBrowserClient(url, key);
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    const data = new FormData(event.currentTarget);
    const email = String(data.get("email") ?? "").trim();
    const password = String(data.get("password") ?? "");
    try {
      const supabase = client();
      const result = isSignup
        ? await supabase.auth.signUp({ email, password, options: { data: { display_name: String(data.get("displayName") ?? "").trim() }, emailRedirectTo: `${window.location.origin}/auth/callback?next=/sessions` } })
        : await supabase.auth.signInWithPassword({ email, password });
      if (result.error) throw result.error;
      if (isSignup && !result.data.session) {
        setError("Check your inbox to confirm your email, then come back to sign in.");
        setBusy(false); return;
      }
      router.replace(params.get("next") || "/sessions"); router.refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Something went wrong. Please try again."); setBusy(false); }
  }

  async function googleSignIn() {
    setBusy(true); setError("");
    try {
      const supabase = client();
      const { error: authError } = await supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: `${window.location.origin}/auth/callback?next=/sessions` } });
      if (authError) throw authError;
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Google sign-in could not start."); setBusy(false); }
  }

  return <div className="auth-card"><Link href="/" className="wordmark auth-wordmark">who&apos;s reading<span>?</span></Link><div className="section-kicker">YOUR NEXT CHAPTER</div><h1>{isSignup ? "Come read with us." : "Welcome back."}</h1><p className="auth-intro">{isSignup ? "Create a little space for your next good read." : "Pick up where your reading people left off."}</p><button className="google-button" type="button" onClick={googleSignIn} disabled={busy}><span className="google-g">G</span> Continue with Google</button><div className="auth-divider"><span/>or with email<span/></div><form className="auth-form" onSubmit={submit}>{isSignup && <label>Display name<input name="displayName" required minLength={2} maxLength={40} autoComplete="name" placeholder="What should we call you?"/></label>}<label>Email address<input name="email" required type="email" autoComplete="email" placeholder="you@example.com"/></label><label>Password<input name="password" required type="password" minLength={8} autoComplete={isSignup ? "new-password" : "current-password"} placeholder="At least 8 characters"/></label>{error && <p className="form-error" role="alert">{error}</p>}<button className="primary-cta auth-submit" type="submit" disabled={busy}>{busy ? "One moment…" : isSignup ? "Create account" : "Sign in"}<span>→</span></button></form><p className="auth-switch">{isSignup ? "Already reading with us?" : "New around here?"} <Link href={isSignup ? "/sign-in" : "/sign-up"}>{isSignup ? "Sign in" : "Create an account"}</Link></p><p className="auth-quiet">A quiet corner for people who love a good story.</p></div>;
}
