"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

export type SessionCardData = { id: string; title: string; author: string; createdAt: string; creator: string; creatorId: string | null; chapterCount: number; memberCount: number; joined: boolean; currentChapterId: string | null; currentChapter: string };

export function SessionBrowser({ sessions, currentUserId }: { sessions: SessionCardData[]; currentUserId: string }) {
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState("Discover");
  const visible = useMemo(() => sessions.filter((session) => {
    const matchesText = `${session.title} ${session.author}`.toLowerCase().includes(query.trim().toLowerCase());
    const matchesTab = tab === "Discover" || (tab === "Created" ? session.creatorId === currentUserId : session.joined && session.creatorId !== currentUserId);
    return matchesText && matchesTab;
  }), [currentUserId, query, sessions, tab]);
  return <><div className="session-controls"><div className="session-tabs">{["Discover", "Created", "Joined"].map((name) => <button key={name} className={tab === name ? "active" : ""} onClick={() => setTab(name)}>{name}</button>)}</div><label className="session-search"><span>⌕</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search books or authors" aria-label="Search reading sessions"/><kbd>⌘ K</kbd></label></div>{visible.length ? <div className="sessions-grid">{visible.map((session, index) => <article className="session-card" key={session.id}><div className={`session-card-art session-art-${index % 4}`}><span className="session-art-kicker">A SHARED STORY</span><span className="session-art-title">{session.title}</span><span className="session-art-author">{session.author}</span><span className="session-art-mark">✳</span></div><div className="session-card-body"><div className="session-card-meta"><span>{session.chapterCount} {session.chapterCount === 1 ? "chapter" : "chapters"}</span><span className="meta-dot">·</span><span>{session.memberCount} {session.memberCount === 1 ? "reader" : "readers"}</span></div><h2>{session.title}</h2><p className="session-author">by {session.author}</p>{session.joined && <p className="session-progress">You’re on: <strong>{session.currentChapter}</strong></p>}<div className="session-card-foot"><span>Started by <strong>{session.creator}</strong></span><Link href={`/sessions/${session.id}`}>{session.joined ? "Open session" : "Take a look"}<span>→</span></Link></div></div></article>)}</div> : <div className="empty-catalog"><span>✳</span><h2>{query ? "No stories found just yet." : tab === "Discover" ? "Your reading circle starts here." : `No ${tab.toLowerCase()} sessions yet.`}</h2><p>{query ? "Try a title or author with a different spelling." : "Start a session and invite the world to read along."}</p>{!query && tab !== "Joined" && <Link href="/sessions/new" className="primary-cta">Start a session <span>→</span></Link>}</div>}</>;
}
