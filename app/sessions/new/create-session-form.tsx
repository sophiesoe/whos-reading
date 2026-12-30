"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createBrowserClient } from "@supabase/ssr";

export function CreateSessionForm() {
  const [chapters, setChapters] = useState([""]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError("");
    const data = new FormData(event.currentTarget);
    const title = String(data.get("title") ?? "").trim();
    const author = String(data.get("author") ?? "").trim();
    const chapterTitles = chapters.map((value) => value.trim()).filter(Boolean);
    if (!title || !author || chapterTitles.length === 0) { setError("Add a title, an author, and at least one chapter to continue."); return; }
    if (title.length > 200 || author.length > 200 || chapterTitles.length > 100 || chapterTitles.some((chapter) => chapter.length > 120)) { setError("Please check the character limits and keep your chapter list to 100 or fewer."); return; }
    setBusy(true);
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if (!url || !key) { setError("Supabase is not configured yet."); setBusy(false); return; }
    const supabase = createBrowserClient(url, key);
    const { data: id, error: createError } = await supabase.rpc("create_session", { title, author, chapter_titles: chapterTitles });
    if (createError || !id) { setError(createError?.message ?? "The session could not be created."); setBusy(false); return; }
    router.push(`/sessions/${id}`); router.refresh();
  }
  return <form className="create-form" onSubmit={submit}><label>Book title<input name="title" required maxLength={200} placeholder="What are we reading?"/></label><label>Author<input name="author" required maxLength={200} placeholder="Who wrote it?"/></label><div className="chapter-form-label"><div><strong>Chapters</strong><span>Put them in reading order</span></div><span>{chapters.length} / 100</span></div><div className="chapter-fields">{chapters.map((chapter, index) => <div className="chapter-row" key={index}><span className="chapter-number">{String(index + 1).padStart(2, "0")}</span><input aria-label={`Chapter ${index + 1}`} maxLength={120} value={chapter} onChange={(event) => setChapters((current) => current.map((item, itemIndex) => itemIndex === index ? event.target.value : item))} placeholder={`Chapter ${index + 1} title`}/>{chapters.length > 1 && <button type="button" aria-label={`Remove chapter ${index + 1}`} className="remove-chapter" onClick={() => setChapters((current) => current.filter((_, itemIndex) => itemIndex !== index))}>×</button>}</div>)}</div>{chapters.length < 100 && <button className="add-chapter" type="button" onClick={() => setChapters((current) => [...current, ""])}>＋ Add another chapter</button>}{error && <p className="form-error" role="alert">{error}</p>}<button className="primary-cta create-submit" type="submit" disabled={busy}>{busy ? "Setting up your session…" : "Create reading session"}<span>→</span></button><p className="form-footnote">You’ll join automatically, and you can add or change chapters later.</p></form>;
}
