"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createBrowserClient } from "@supabase/ssr";

export function AccountAvatar() {
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [initial, setInitial] = useState("R");

  useEffect(() => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if (!url || !key) return;
    const supabase = createBrowserClient(url, key);
    void (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data: profile } = await supabase.from("profiles").select("display_name,avatar_url").eq("id", user.id).maybeSingle();
      setInitial(profile?.display_name?.trim().slice(0, 1).toUpperCase() || "R");
      setAvatarUrl(profile?.avatar_url ?? null);
    })();
  }, []);

  return <Link className="top-avatar" href="/account" aria-label="Your account">{avatarUrl ? <img src={avatarUrl} alt=""/> : initial}</Link>;
}
