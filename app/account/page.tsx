import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { io } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { AccountForm } from "./account-form";

export default function AccountPage() {
  return <main className="workspace-page"><header className="workspace-topbar"><Link className="wordmark" href="/">who&apos;s reading<span>?</span></Link><Link className="back-link" href="/sessions">← Your sessions</Link></header><Suspense fallback={<div className="page-content narrow-content"><div className="eyebrow"><span className="sun-dot"/> YOUR LITTLE CORNER</div><h1>Your account.</h1><p className="form-lede">Opening your account…</p></div>}><AccountContent/></Suspense></main>;
}

async function AccountContent() {
  await io();
  const supabase = await createSupabaseServerClient();
  if (!supabase) redirect("/");
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/sign-in?next=/account");
  const { data: profile } = await supabase.from("profiles").select("display_name,avatar_url").eq("id", user.id).maybeSingle();
  return <div className="page-content narrow-content"><div className="eyebrow"><span className="sun-dot"/> YOUR LITTLE CORNER</div><h1>Your account.</h1><p className="form-lede">A name your reading friends will recognize.</p><AccountForm initialName={profile?.display_name ?? "Reader"} initialAvatarUrl={profile?.avatar_url ?? null}/></div>;
}
