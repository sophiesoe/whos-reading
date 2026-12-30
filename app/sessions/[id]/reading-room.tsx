"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createBrowserClient } from "@supabase/ssr";

type Chapter = { id: string; title: string; position: number };
type Reaction = { userId: string; kind: string };
type RoomComment = { id: string; author_id: string | null; author: string; avatarUrl: string | null; body: string; created_at: string; updated_at: string | null; reactions: Reaction[] };
type Member = { userId: string; name: string; avatarUrl: string | null; currentChapterId: string | null; currentChapter: string; progressUpdatedAt: string | null };
export type RoomData = { session: { id: string; title: string; author: string; creatorId: string | null; creator: string }; chapters: Chapter[]; members: Member[]; comments: RoomComment[]; userId: string; displayName: string };

const reactionItems = [
  { kind: "like", label: "Like", icon: "♡" },
  { kind: "love", label: "Love", icon: "♥" },
  { kind: "insightful", label: "Insightful", icon: "✦" },
  { kind: "funny", label: "Funny", icon: "☻" },
];

export function ReadingRoom({ room }: { room: RoomData }) {
  const [error, setError] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(room.session.title);
  const [author, setAuthor] = useState(room.session.author);
  const router = useRouter();
  const membership = room.members.find((member) => member.userId === room.userId);
  const isCreator = room.session.creatorId === room.userId;

  function client() {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if (!url || !key) throw new Error("Supabase is not configured.");
    return createBrowserClient(url, key);
  }

  useEffect(() => {
    const supabase = client();
    const channel = supabase.channel(`room-${room.session.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "comments", filter: `session_id=eq.${room.session.id}` }, () => router.refresh())
      .on("postgres_changes", { event: "*", schema: "public", table: "memberships", filter: `session_id=eq.${room.session.id}` }, () => router.refresh())
      .on("postgres_changes", { event: "*", schema: "public", table: "reactions" }, () => router.refresh())
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [room.session.id, router]);

  async function join() {
    setBusy(true);
    setError("");
    try {
      const { error: writeError } = await client().from("memberships").insert({ session_id: room.session.id, user_id: room.userId, current_chapter_id: null });
      if (writeError) throw writeError;
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not join this session.");
    }
    setBusy(false);
  }

  async function updateChapter(chapterId: string) {
    setError("");
    const { error: writeError } = await client().from("memberships").update({ current_chapter_id: chapterId, progress_updated_at: new Date().toISOString() }).eq("session_id", room.session.id).eq("user_id", room.userId);
    if (writeError) setError(writeError.message);
    else router.refresh();
  }

  async function saveSession(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanTitle = title.trim();
    const cleanAuthor = author.trim();
    if (cleanTitle.length < 1 || cleanTitle.length > 200 || cleanAuthor.length < 1 || cleanAuthor.length > 200) {
      setError("Add a title and author, each under 200 characters.");
      return;
    }

    setBusy(true);
    setError("");
    try {
      const { data, error: writeError } = await client().from("sessions").update({ title: cleanTitle, author: cleanAuthor }).eq("id", room.session.id).eq("creator_id", room.userId).select("id").maybeSingle();
      if (writeError) throw writeError;
      if (!data) throw new Error("Only the session creator can edit this session.");
      setTitle(cleanTitle);
      setAuthor(cleanAuthor);
      setEditing(false);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save session details.");
    } finally {
      setBusy(false);
    }
  }

  async function deleteSession() {
    if (!window.confirm("Delete this reading session? Its chapters, progress, and conversation will also be removed.")) return;
    setBusy(true);
    setError("");
    try {
      const { data, error: deleteError } = await client().from("sessions").delete().eq("id", room.session.id).eq("creator_id", room.userId).select("id").maybeSingle();
      if (deleteError) throw deleteError;
      if (!data) throw new Error("Only the session creator can delete this session.");
      router.replace("/sessions");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not delete this session.");
      setBusy(false);
    }
  }

  async function postComment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = body.trim();
    if (!trimmed) return;
    setBusy(true);
    setError("");
    const { error: writeError } = await client().from("comments").insert({ session_id: room.session.id, author_id: room.userId, body: trimmed });
    if (writeError) setError(writeError.message);
    else { setBody(""); router.refresh(); }
    setBusy(false);
  }

  async function toggleReaction(comment: RoomComment, kind: string) {
    setError("");
    const current = comment.reactions.find((reaction) => reaction.userId === room.userId);
    const supabase = client();
    const result = current
      ? current.kind === kind
        ? await supabase.from("reactions").delete().eq("comment_id", comment.id).eq("user_id", room.userId)
        : await supabase.from("reactions").update({ kind }).eq("comment_id", comment.id).eq("user_id", room.userId)
      : await supabase.from("reactions").insert({ comment_id: comment.id, user_id: room.userId, kind });
    if (result.error) setError(result.error.message);
    else router.refresh();
  }

  return <>
    <div className="room-breadcrumb"><Link href="/sessions">Reading sessions</Link><span>·</span>{room.session.creator}</div>
    <div className="room-header">
      <div className="room-heading">
        <div className="eyebrow"><span className="sun-dot"/> A SHARED READING SESSION</div>
        {editing ? <form className="session-edit-form" onSubmit={saveSession}>
          <label>Book title<input value={title} maxLength={200} onChange={(event) => setTitle(event.target.value)} required/></label>
          <label>Author<input value={author} maxLength={200} onChange={(event) => setAuthor(event.target.value)} required/></label>
          <div className="session-manage-actions"><button className="primary-cta" type="submit" disabled={busy}>{busy ? "Saving…" : "Save changes"}</button><button className="session-manage-button" type="button" disabled={busy} onClick={() => { setEditing(false); setTitle(room.session.title); setAuthor(room.session.author); }}>Cancel</button></div>
        </form> : <><h1>{room.session.title}</h1><p className="room-author">by {room.session.author}</p><p className="room-created">Started by {room.session.creator}</p></>}
      </div>
      <div className="room-header-side">
        {isCreator && !editing && <div className="session-manage-actions"><button className="session-manage-button" type="button" onClick={() => { setError(""); setEditing(true); }}>Edit session</button><button className="session-manage-button danger" type="button" onClick={deleteSession} disabled={busy}>{busy ? "Deleting…" : "Delete session"}</button></div>}
        <div className="room-cover" aria-hidden="true"><span>NOW<br/>READING</span><b>✳</b></div>
      </div>
    </div>
    {error && <p className="form-error" role="alert">{error}</p>}
    <div className="room-layout">
      <section className="room-main">
        <div className="room-section-title"><div><div className="section-kicker">THE PEOPLE IN THESE PAGES</div><h2>Reading together <span>{room.members.length}</span></h2></div>{!membership && <button className="primary-cta join-button" onClick={join} disabled={busy}>{busy ? "Joining…" : "Join this session"}<span>→</span></button>}</div>
        {membership && <div className="progress-picker"><label htmlFor="current-chapter">Your current chapter</label><select id="current-chapter" value={membership.currentChapterId ?? ""} onChange={(event) => event.target.value && updateChapter(event.target.value)}><option value="" disabled>Choose where you are…</option>{room.chapters.map((chapter) => <option value={chapter.id} key={chapter.id}>Chapter {chapter.position}: {chapter.title}</option>)}</select></div>}
        <div className="roster">{room.members.map((member) => {
          const chapter = room.chapters.find((item) => item.id === member.currentChapterId);
          const progress = chapter && room.chapters.length ? Math.round((chapter.position / room.chapters.length) * 100) : 0;
          const chapterLabel = chapter ? `Chapter ${chapter.position} of ${room.chapters.length}: ${chapter.title}` : "Not started yet";
          return <div className="roster-row" key={member.userId}>
            <span className="roster-avatar">{member.avatarUrl ? <img src={member.avatarUrl} alt=""/> : member.name.slice(0, 1).toUpperCase()}</span>
            <div className="roster-member-info"><strong>{member.name}{member.userId === room.userId ? " (you)" : ""}</strong><span className="roster-chapter">{chapterLabel}</span><div className="reader-progress" role="progressbar" aria-label={`${member.name}'s reading progress`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}><span style={{ width: `${progress}%` }}/></div></div>
            <span className="reader-progress-value">{chapter ? `${progress}%` : "Not started"}</span>
          </div>;
        })}</div>
        <div className="chapter-distribution"><div className="section-kicker">THE CHAPTERS</div>{room.chapters.map((chapter) => { const readers = room.members.filter((member) => member.currentChapterId === chapter.id).length; return <div className="chapter-line" key={chapter.id}><span className="chapter-line-number">{String(chapter.position).padStart(2, "0")}</span><span>{chapter.title}</span><span className="chapter-reader-count">{readers} {readers === 1 ? "reader" : "readers"}</span></div>; })}</div>
      </section>
      <aside className="discussion-panel"><div className="section-kicker">MARGINS & MUSINGS</div><h2>The conversation</h2><p className="discussion-subtitle">A little note from wherever you are.</p><div className="comments-list">{room.comments.length ? room.comments.map((comment) => <article className="comment" key={comment.id}><div className="comment-top"><span className="comment-avatar">{comment.avatarUrl ? <img src={comment.avatarUrl} alt=""/> : comment.author.slice(0, 1).toUpperCase()}</span><strong>{comment.author}</strong><time>{new Date(comment.created_at).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</time></div><p>{comment.body}</p>{comment.updated_at && <span className="edited-note">Edited</span>}{membership && comment.author_id !== room.userId && <div className="reaction-row">{reactionItems.map((item) => { const matching = comment.reactions.filter((reaction) => reaction.kind === item.kind); const mine = matching.some((reaction) => reaction.userId === room.userId); return <button className={mine ? "reaction active" : "reaction"} title={item.label} aria-label={`${item.label}, ${matching.length}`} key={item.kind} onClick={() => toggleReaction(comment, item.kind)}>{item.icon}{matching.length > 0 && <small>{matching.length}</small>}</button>; })}</div>}</article>) : <div className="empty-thread"><span>✧</span><strong>The first page is still blank.</strong><p>Start the conversation whenever you’re ready.</p></div>}</div>{membership ? <form className="comment-form" onSubmit={postComment}><textarea value={body} maxLength={2000} onChange={(event) => setBody(event.target.value)} placeholder="Leave a thought in the margins…" aria-label="Write a comment"/><div><span>{body.length} / 2000</span><button className="primary-cta" disabled={busy || !body.trim()}>{busy ? "Sending…" : "Share a thought"}<span>→</span></button></div></form> : <p className="join-to-talk">Join the session to share a thought or react to a note.</p>}</aside>
    </div>
  </>;
}
