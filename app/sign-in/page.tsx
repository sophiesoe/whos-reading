import { Suspense } from "react";
import { AuthForm } from "../auth-form";

export default function SignInPage() {
  return <main className="auth-page"><Suspense fallback={<div className="auth-card auth-loading">Opening your reading corner…</div>}><AuthForm mode="sign-in"/></Suspense></main>;
}
