import Link from "next/link";
import { redirect } from "next/navigation";
import { io } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function HomeNavActions() {
  await io();
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = supabase ? await supabase.auth.getUser() : { data: { user: null } };
  if (user) redirect("/sessions");

  return <div className="landing-actions"><Link className="login-link" href="/sign-in">Sign in</Link><Link className="nav-cta" href="/sign-up">Get started <span>→</span></Link></div>;
}
