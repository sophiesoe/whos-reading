import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const authError = request.nextUrl.searchParams.get("error_description") ?? request.nextUrl.searchParams.get("error");
  const next = request.nextUrl.searchParams.get("next") ?? "/sessions";
  if (authError) {
    const signIn = new URL("/sign-in", request.url);
    signIn.searchParams.set("error", authError.slice(0, 300));
    return NextResponse.redirect(signIn);
  }
  const supabase = await createSupabaseServerClient();
  if (code && supabase) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(next.startsWith("/") ? next : "/sessions", request.url));
  }
  return NextResponse.redirect(new URL("/sign-in?error=confirmation", request.url));
}
