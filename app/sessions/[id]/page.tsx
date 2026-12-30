import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { io } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ReadingRoom, type RoomData } from "./reading-room";

export default function SessionPage({ params }: PageProps<"/sessions/[id]">) {
  return <main className="workspace-page"><header className="workspace-topbar"><Link className="wordmark" href="/">who&apos;s reading<span>?</span></Link><Link className="back-link" href="/sessions">← All sessions</Link></header><Suspense fallback={<div className="page-content room-page"><div className="eyebrow"><span className="sun-dot"/> A SHARED READING SESSION</div><h1>Opening the reading room…</h1><div className="session-loading-card" aria-hidden="true"><div className="session-loading-cover"/><div className="session-loading-line"/><div className="session-loading-line short"/></div></div>}><SessionContent params={params}/></Suspense></main>;
}

async function SessionContent({ params }: { params: PageProps<"/sessions/[id]">["params"] }) {
  await io();
  const { id } = await params;
  const supabase = await createSupabaseServerClient();
  if (!supabase) return <main className="workspace-page"><div className="page-content">Supabase is not configured.</div></main>;
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect(`/sign-in?next=${encodeURIComponent(`/sessions/${id}`)}`);
  const { data: session } = await supabase.from("sessions").select("id,title,author,creator_id,created_at").eq("id", id).maybeSingle();
  if (!session) notFound();
  const [{ data: chapters }, { data: memberships }, { data: comments }, { data: profile }] = await Promise.all([
    supabase.from("chapters").select("id,title,position").eq("session_id", id).order("position"),
    supabase.from("memberships").select("user_id,current_chapter_id,joined_at,progress_updated_at").eq("session_id", id),
    supabase.from("comments").select("id,author_id,body,created_at,updated_at").eq("session_id", id).order("created_at", { ascending: true }).limit(50),
    supabase.from("profiles").select("display_name,avatar_url").eq("id", user.id).maybeSingle(),
  ]);
  const userIds = [...new Set([...(memberships ?? []).map((item) => item.user_id), ...(comments ?? []).map((item) => item.author_id).filter((item): item is string => Boolean(item)), ...(session.creator_id ? [session.creator_id] : [])])];
  const commentIds = (comments ?? []).map((comment) => comment.id);
  const [{ data: profiles }, { data: reactions }] = await Promise.all([
    userIds.length ? supabase.from("profiles").select("id,display_name,avatar_url").in("id", userIds) : { data: [] },
    commentIds.length ? supabase.from("reactions").select("comment_id,user_id,kind").in("comment_id", commentIds) : { data: [] },
  ]);
  const names = new Map((profiles ?? []).map((item) => [item.id, item.display_name]));
  const avatars = new Map((profiles ?? []).map((item) => [item.id, item.avatar_url]));
  const chapterNames = new Map((chapters ?? []).map((item) => [item.id, item.title]));
  const room: RoomData = {
    session: { id: session.id, title: session.title, author: session.author, creatorId: session.creator_id, creator: session.creator_id ? names.get(session.creator_id) ?? "Deleted member" : "Deleted member" },
    chapters: chapters ?? [],
    members: (memberships ?? []).map((item) => ({ userId: item.user_id, name: names.get(item.user_id) ?? "Reader", avatarUrl: avatars.get(item.user_id) ?? null, currentChapterId: item.current_chapter_id, currentChapter: item.current_chapter_id ? chapterNames.get(item.current_chapter_id) ?? "Not started" : "Not started", progressUpdatedAt: item.progress_updated_at })),
    comments: (comments ?? []).map((item) => ({ ...item, author: item.author_id ? names.get(item.author_id) ?? "Deleted member" : "Deleted member", avatarUrl: item.author_id ? avatars.get(item.author_id) ?? null : null, reactions: (reactions ?? []).filter((reaction) => reaction.comment_id === item.id).map((reaction) => ({ userId: reaction.user_id, kind: reaction.kind })) })),
    userId: user.id, displayName: profile?.display_name ?? "Reader",
  };
  return <div className="page-content room-page"><ReadingRoom room={room}/></div>;
}
