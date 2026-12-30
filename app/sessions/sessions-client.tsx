"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createBrowserClient } from "@supabase/ssr";
import { SessionBrowser, type SessionCardData } from "./session-browser";
import { SessionsFallback } from "./sessions-fallback";

export function SessionsClient() {
  const [sessions, setSessions] = useState<SessionCardData[]>([]);
  const [currentUserId, setCurrentUserId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const router = useRouter();

  useEffect(() => {
    let cancelled = false;

    async function loadSessions() {
      try {
        const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
        const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
        if (!url || !publishableKey) throw new Error("Supabase is not configured yet.");
        const supabase = createBrowserClient(url, publishableKey);
        const { data: { user }, error: authError } = await supabase.auth.getUser();
        if (authError) throw authError;
        if (!user) {
          router.replace("/sign-in?next=/sessions");
          return;
        }

        const [{ data: sessionsData, error: sessionsError }, { data: ownMemberships, error: membershipsError }] = await Promise.all([
          supabase.from("sessions").select("id,title,author,created_at,creator_id,chapters(id,title,position),memberships(user_id,current_chapter_id)").order("created_at", { ascending: false }).limit(50),
          supabase.from("memberships").select("session_id,current_chapter_id").eq("user_id", user.id),
        ]);
        if (sessionsError) throw sessionsError;
        if (membershipsError) throw membershipsError;

        const creatorIds = [...new Set((sessionsData ?? []).map((session) => session.creator_id).filter((id): id is string => Boolean(id)))];
        const { data: creators, error: creatorsError } = creatorIds.length
          ? await supabase.from("profiles").select("id,display_name").in("id", creatorIds)
          : { data: [], error: null };
        if (creatorsError) throw creatorsError;
        const creatorNames = new Map((creators ?? []).map((creator) => [creator.id, creator.display_name]));
        const progress = new Map((ownMemberships ?? []).map((membership) => [membership.session_id, membership.current_chapter_id]));
        const chapterTitleById = new Map((sessionsData ?? []).flatMap((session) => session.chapters.map((chapter) => [chapter.id, chapter.title] as const)));
        const cards: SessionCardData[] = (sessionsData ?? []).map((session) => ({
          id: session.id, title: session.title, author: session.author, createdAt: session.created_at,
          creator: session.creator_id ? creatorNames.get(session.creator_id) ?? "Deleted member" : "Deleted member",
          creatorId: session.creator_id, chapterCount: session.chapters.length, memberCount: session.memberships.length,
          joined: progress.has(session.id), currentChapterId: progress.get(session.id) ?? null,
          currentChapter: progress.get(session.id) ? chapterTitleById.get(progress.get(session.id)!) ?? "Not started" : "Not started",
        }));
        if (!cancelled) {
          setCurrentUserId(user.id);
          setSessions(cards);
        }
      } catch (cause) {
        if (!cancelled) setError(cause instanceof Error ? cause.message : "Reading sessions could not be loaded.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadSessions();
    return () => { cancelled = true; };
  }, [router]);

  if (loading) return <SessionsFallback/>;
  if (error) return <div className="page-content"><p className="form-error" role="alert">{error}</p></div>;
  return <div className="page-content"><div className="sessions-hero"><div><div className="eyebrow"><span className="sun-dot"/> YOUR READING CIRCLE</div><h1>Stories bring us<br className="mobile-break"/> <em>together.</em></h1><p>See what everyone’s reading. Join a conversation, or start a new one.</p></div><Link className="primary-cta" href="/sessions/new"><span>＋</span> Start a session</Link></div><SessionBrowser sessions={sessions} currentUserId={currentUserId}/></div>;
}
