import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Alert, Image, Modal, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { requireSupabase } from "../../../lib/supabase";
import { useAuth } from "../../../lib/session-context";
import { colors, styles } from "../../../lib/theme";

type Chapter = { id: string; title: string; position: number };
type Reaction = { userId: string; kind: string };
type Member = { userId: string; name: string; avatarUrl: string | null; currentChapterId: string | null };
type Comment = { id: string; authorId: string | null; author: string; avatarUrl: string | null; body: string; createdAt: string; updatedAt: string | null; reactions: Reaction[] };
type Room = { id: string; title: string; author: string; creatorId: string | null; creator: string; chapters: Chapter[]; members: Member[]; comments: Comment[] };
const reactionOptions = [{ kind: "like", icon: "♡", label: "Like" }, { kind: "love", icon: "♥", label: "Love" }, { kind: "insightful", icon: "✦", label: "Insightful" }, { kind: "funny", icon: "☻", label: "Funny" }];

export default function SessionDetailScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  const { user } = useAuth();
  const [room, setRoom] = useState<Room | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [body, setBody] = useState("");
  const [showChapters, setShowChapters] = useState(false);
  const [editSessionOpen, setEditSessionOpen] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editAuthor, setEditAuthor] = useState("");
  const [editComment, setEditComment] = useState<Comment | null>(null);
  const [editBody, setEditBody] = useState("");
  const supabase = requireSupabase();

  const load = useCallback(async () => {
    if (!id || !user) return;
    setError("");
    try {
      const { data: session, error: sessionError } = await supabase.from("sessions").select("id,title,author,creator_id").eq("id", id).maybeSingle();
      if (sessionError) throw sessionError;
      if (!session) throw new Error("This reading session could not be found.");
      const [{ data: chapters, error: chapterError }, { data: memberships, error: membershipError }, { data: comments, error: commentError }] = await Promise.all([
        supabase.from("chapters").select("id,title,position").eq("session_id", id).order("position"),
        supabase.from("memberships").select("user_id,current_chapter_id").eq("session_id", id),
        supabase.from("comments").select("id,author_id,body,created_at,updated_at").eq("session_id", id).order("created_at", { ascending: true }).limit(50),
      ]);
      if (chapterError) throw chapterError;
      if (membershipError) throw membershipError;
      if (commentError) throw commentError;
      const ids = [...new Set([...(memberships ?? []).map((item) => item.user_id), ...(comments ?? []).map((item) => item.author_id).filter((item): item is string => Boolean(item)), ...(session.creator_id ? [session.creator_id] : [])])];
      const commentIds = (comments ?? []).map((item) => item.id);
      const [{ data: profiles, error: profileError }, { data: reactions, error: reactionError }] = await Promise.all([
        ids.length ? supabase.from("profiles").select("id,display_name,avatar_url").in("id", ids) : { data: [], error: null },
        commentIds.length ? supabase.from("reactions").select("comment_id,user_id,kind").in("comment_id", commentIds) : { data: [], error: null },
      ]);
      if (profileError) throw profileError;
      if (reactionError) throw reactionError;
      const profileMap = new Map((profiles ?? []).map((profile) => [profile.id, profile]));
      setRoom({
        id: session.id, title: session.title, author: session.author, creatorId: session.creator_id,
        creator: session.creator_id ? profileMap.get(session.creator_id)?.display_name ?? "Deleted member" : "Deleted member",
        chapters: chapters ?? [],
        members: (memberships ?? []).map((item) => ({ userId: item.user_id, name: profileMap.get(item.user_id)?.display_name ?? "Reader", avatarUrl: profileMap.get(item.user_id)?.avatar_url ?? null, currentChapterId: item.current_chapter_id })),
        comments: (comments ?? []).map((item) => ({ id: item.id, authorId: item.author_id, author: item.author_id ? profileMap.get(item.author_id)?.display_name ?? "Deleted member" : "Deleted member", avatarUrl: item.author_id ? profileMap.get(item.author_id)?.avatar_url ?? null : null, body: item.body, createdAt: item.created_at, updatedAt: item.updated_at, reactions: (reactions ?? []).filter((reaction) => reaction.comment_id === item.id).map((reaction) => ({ userId: reaction.user_id, kind: reaction.kind })) })),
      });
    } catch (cause) { setError(cause instanceof Error ? cause.message : "This reading session could not be loaded."); }
    finally { setLoading(false); }
  }, [id, supabase, user]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (!id) return;
    const channel = supabase.channel(`mobile-room-${id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "comments", filter: `session_id=eq.${id}` }, () => { void load(); })
      .on("postgres_changes", { event: "*", schema: "public", table: "memberships", filter: `session_id=eq.${id}` }, () => { void load(); })
      .on("postgres_changes", { event: "*", schema: "public", table: "reactions" }, () => { void load(); })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [id, load, supabase]);

  const membership = room?.members.find((member) => member.userId === user?.id);
  const isCreator = room?.creatorId === user?.id;
  const chapterById = useMemo(() => new Map((room?.chapters ?? []).map((chapter) => [chapter.id, chapter])), [room?.chapters]);

  async function join() {
    if (!room || !user) return;
    setBusy(true); setError("");
    const { error: writeError } = await supabase.from("memberships").insert({ session_id: room.id, user_id: user.id, current_chapter_id: null });
    if (writeError) setError(writeError.message); else await load();
    setBusy(false);
  }

  async function updateChapter(chapterId: string) {
    if (!room || !user) return;
    setBusy(true); setError("");
    const { error: writeError } = await supabase.from("memberships").update({ current_chapter_id: chapterId, progress_updated_at: new Date().toISOString() }).eq("session_id", room.id).eq("user_id", user.id);
    if (writeError) setError(writeError.message); else { setShowChapters(false); await load(); }
    setBusy(false);
  }

  async function leave() {
    if (!room || !user) return;
    Alert.alert("Leave this session?", "You’ll disappear from the reading roster. Your comments will stay.", [{ text: "Cancel", style: "cancel" }, { text: "Leave session", style: "destructive", onPress: async () => { const { error: leaveError } = await supabase.from("memberships").delete().eq("session_id", room.id).eq("user_id", user.id); if (leaveError) setError(leaveError.message); else await load(); } }]);
  }

  async function postComment() {
    if (!room || !user || !body.trim()) return;
    const clean = body.trim();
    if (clean.length > 2000) { setError("Comments can be up to 2,000 characters."); return; }
    setBusy(true); setError("");
    const { error: writeError } = await supabase.from("comments").insert({ session_id: room.id, author_id: user.id, body: clean });
    if (writeError) setError(writeError.message); else { setBody(""); await load(); }
    setBusy(false);
  }

  async function toggleReaction(comment: Comment, kind: string) {
    if (!user) return;
    const current = comment.reactions.find((reaction) => reaction.userId === user.id);
    const result = current ? current.kind === kind
      ? await supabase.from("reactions").delete().eq("comment_id", comment.id).eq("user_id", user.id)
      : await supabase.from("reactions").update({ kind }).eq("comment_id", comment.id).eq("user_id", user.id)
      : await supabase.from("reactions").insert({ comment_id: comment.id, user_id: user.id, kind });
    if (result.error) setError(result.error.message); else await load();
  }

  async function saveSession() {
    if (!room || !user) return;
    const cleanTitle = editTitle.trim(); const cleanAuthor = editAuthor.trim();
    if (!cleanTitle || cleanTitle.length > 200 || !cleanAuthor || cleanAuthor.length > 200) { setError("Title and author must each be 1 to 200 characters."); return; }
    setBusy(true); setError("");
    const { data, error: writeError } = await supabase.from("sessions").update({ title: cleanTitle, author: cleanAuthor }).eq("id", room.id).eq("creator_id", user.id).select("id").maybeSingle();
    if (writeError) setError(writeError.message); else if (!data) setError("Only the session creator can edit it."); else { setEditSessionOpen(false); await load(); }
    setBusy(false);
  }

  function deleteSession() {
    if (!room || !user) return;
    Alert.alert("Delete reading session?", "Its chapters, progress, and conversation will also be removed.", [{ text: "Cancel", style: "cancel" }, { text: "Delete", style: "destructive", onPress: async () => { const { data, error: deleteError } = await supabase.from("sessions").delete().eq("id", room.id).eq("creator_id", user.id).select("id").maybeSingle(); if (deleteError) setError(deleteError.message); else if (data) router.replace("/(app)/(tabs)/sessions"); else setError("Only the session creator can delete it."); } }]);
  }

  async function saveComment() {
    if (!editComment || !user) return;
    const clean = editBody.trim();
    if (!clean || clean.length > 2000) { setError("Comments must be 1 to 2,000 characters."); return; }
    setBusy(true); setError("");
    const { error: updateError } = await supabase.from("comments").update({ body: clean }).eq("id", editComment.id).eq("author_id", user.id);
    if (updateError) setError(updateError.message); else { setEditComment(null); await load(); }
    setBusy(false);
  }

  function deleteComment(comment: Comment) {
    if (!user) return;
    Alert.alert("Delete comment?", "Its reactions will also be removed.", [{ text: "Cancel", style: "cancel" }, { text: "Delete", style: "destructive", onPress: async () => { const { error: deleteError } = await supabase.from("comments").delete().eq("id", comment.id).eq("author_id", user.id); if (deleteError) setError(deleteError.message); else await load(); } }]);
  }

  if (loading) return <View style={[styles.screen, { alignItems: "center", justifyContent: "center" }]}><ActivityIndicator color={colors.green}/></View>;
  if (!room) return <View style={[styles.screen, { padding: 22, justifyContent: "center" }]}><Text style={styles.error}>{error || "This reading session could not be found."}</Text><Pressable onPress={() => router.back()} style={{ marginTop: 16 }}><Text style={{ color: colors.green }}>← Back</Text></Pressable></View>;

  const myChapter = membership?.currentChapterId ? chapterById.get(membership.currentChapterId) : null;
  return <View style={styles.screen}><ScrollView contentContainerStyle={{ ...styles.scroll, paddingTop: 15, gap: 14 }}>
    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}><Pressable onPress={() => router.back()}><Text style={{ color: colors.green, fontWeight: "600" }}>← Reading sessions</Text></Pressable>{isCreator ? <View style={{ flexDirection: "row", gap: 15 }}><Pressable onPress={() => { setEditTitle(room.title); setEditAuthor(room.author); setEditSessionOpen(true); }}><Text style={{ color: colors.green, fontSize: 12, fontWeight: "700" }}>Edit</Text></Pressable><Pressable onPress={deleteSession}><Text style={{ color: colors.danger, fontSize: 12, fontWeight: "700" }}>Delete</Text></Pressable></View> : membership ? <Pressable onPress={leave}><Text style={{ color: colors.danger, fontSize: 12, fontWeight: "600" }}>Leave</Text></Pressable> : null}</View>
    <View><Text style={styles.eyebrow}>A SHARED READING SESSION</Text><Text style={styles.title}>{room.title}</Text><Text style={[styles.subtitle, { fontFamily: "Georgia", fontStyle: "italic", fontSize: 15 }]}>by {room.author}</Text><Text style={[styles.subtitle, { fontSize: 11 }]}>Started by {room.creator}</Text></View>
    {error ? <Text style={styles.error}>{error}</Text> : null}
    {!membership && <Pressable style={[styles.button, { alignSelf: "flex-start", minHeight: 39 }]} disabled={busy} onPress={join}><Text style={styles.buttonText}>{busy ? "Joining…" : "Join this session"}</Text></Pressable>}
    {membership && <Pressable style={[styles.card, { flexDirection: "row", alignItems: "center", justifyContent: "space-between" }]} onPress={() => setShowChapters(true)}><View><Text style={styles.eyebrow}>YOUR CURRENT CHAPTER</Text><Text style={{ color: colors.ink, fontSize: 13, fontWeight: "600" }}>{myChapter ? `Chapter ${myChapter.position}: ${myChapter.title}` : "Choose a chapter"}</Text></View><Text style={{ color: colors.green, fontSize: 12 }}>Change ›</Text></Pressable>}
    <View style={styles.card}><Text style={styles.eyebrow}>THE PEOPLE IN THESE PAGES · {room.members.length}</Text>{room.members.map((member) => {
      const chapter = member.currentChapterId ? chapterById.get(member.currentChapterId) : null;
      const progress = chapter && room.chapters.length ? Math.round((chapter.position / room.chapters.length) * 100) : 0;
      return <View key={member.userId} style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: colors.line }}><Avatar name={member.name} url={member.avatarUrl} size={36}/><View style={{ flex: 1 }}><Text style={{ color: colors.ink, fontSize: 12, fontWeight: "700" }}>{member.name}{member.userId === user?.id ? " (you)" : ""}</Text><Text style={{ marginTop: 3, color: colors.muted, fontSize: 10 }}>{chapter ? `Chapter ${chapter.position} of ${room.chapters.length}: ${chapter.title}` : "Not started yet"}</Text><View style={{ height: 4, overflow: "hidden", marginTop: 6, borderRadius: 3, backgroundColor: "#e8eae3" }}><View style={{ width: `${progress}%`, height: 4, backgroundColor: "#82967b" }}/></View></View><Text style={{ color: colors.green, fontSize: 10 }}>{chapter ? `${progress}%` : "Not started"}</Text></View>;
    })}</View>
    <View style={styles.card}><Text style={styles.eyebrow}>CHAPTERS AND READERS</Text>{room.chapters.map((chapter) => { const count = room.members.filter((member) => member.currentChapterId === chapter.id).length; return <View key={chapter.id} style={{ flexDirection: "row", alignItems: "center", gap: 9, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.line }}><Text style={{ color: colors.gold, fontFamily: "Georgia", fontSize: 12 }}>{String(chapter.position).padStart(2, "0")}</Text><Text style={{ flex: 1, color: colors.ink, fontSize: 12 }}>{chapter.title}</Text><Text style={{ color: colors.muted, fontSize: 10 }}>{count} {count === 1 ? "reader" : "readers"}</Text></View>; })}</View>
    <View style={styles.card}><Text style={styles.eyebrow}>MARGINS & MUSINGS</Text><Text style={{ color: colors.ink, fontFamily: "Georgia", fontSize: 22 }}>The conversation</Text><Text style={[styles.subtitle, { marginBottom: 12 }]}>A little note from wherever you are.</Text>
      {room.comments.length ? room.comments.map((comment) => <View key={comment.id} style={{ paddingVertical: 13, borderTopWidth: 1, borderTopColor: colors.line }}><View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}><Avatar name={comment.author} url={comment.avatarUrl} size={29}/><Text style={{ flex: 1, color: colors.ink, fontSize: 11, fontWeight: "700" }}>{comment.author}</Text><Text style={{ color: colors.muted, fontSize: 9 }}>{new Date(comment.createdAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</Text></View><Text style={{ marginTop: 8, marginLeft: 37, color: "#62675f", fontFamily: "Georgia", fontSize: 14, lineHeight: 21 }}>{comment.body}</Text>{comment.updatedAt && <Text style={{ marginLeft: 37, marginTop: 3, color: colors.muted, fontSize: 9, fontStyle: "italic" }}>Edited</Text>}
        {membership && comment.authorId !== user?.id && <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginLeft: 37, marginTop: 9 }}>{reactionOptions.map((option) => { const matches = comment.reactions.filter((item) => item.kind === option.kind); const mine = matches.some((item) => item.userId === user?.id); return <Pressable key={option.kind} onPress={() => void toggleReaction(comment, option.kind)} style={{ flexDirection: "row", gap: 4, alignItems: "center", paddingHorizontal: 8, paddingVertical: 5, borderWidth: 1, borderColor: mine ? "#b7c6ae" : colors.line, borderRadius: 14, backgroundColor: mine ? colors.greenSoft : "white" }}><Text style={{ color: mine ? colors.green : colors.muted, fontSize: 12 }}>{option.icon}</Text>{matches.length > 0 && <Text style={{ color: colors.muted, fontSize: 10 }}>{matches.length}</Text>}</Pressable>; })}</View>}
        {comment.authorId === user?.id && <View style={{ flexDirection: "row", gap: 14, marginLeft: 37, marginTop: 8 }}><Pressable onPress={() => { setEditComment(comment); setEditBody(comment.body); }}><Text style={{ color: colors.green, fontSize: 10, fontWeight: "600" }}>Edit</Text></Pressable><Pressable onPress={() => deleteComment(comment)}><Text style={{ color: colors.danger, fontSize: 10, fontWeight: "600" }}>Delete</Text></Pressable></View>}
      </View>) : <View style={{ paddingVertical: 20 }}><Text style={{ color: colors.ink, fontFamily: "Georgia", fontSize: 16 }}>The first page is still blank.</Text><Text style={styles.subtitle}>Start the conversation whenever you’re ready.</Text></View>}
      {membership ? <View style={{ paddingTop: 13, borderTopWidth: 1, borderTopColor: colors.line }}><Text style={styles.label}>Your thought</Text><TextInput style={[styles.input, { height: 90, paddingTop: 11, textAlignVertical: "top" }]} value={body} onChangeText={setBody} maxLength={2000} multiline placeholder="Leave a thought in the margins…" placeholderTextColor="#a3a59c"/><View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 8 }}><Text style={{ color: colors.muted, fontSize: 10 }}>{body.length} / 2000</Text><Pressable style={[styles.button, { minHeight: 37, opacity: busy || !body.trim() ? 0.5 : 1 }]} disabled={busy || !body.trim()} onPress={postComment}><Text style={styles.buttonText}>{busy ? "Sending…" : "Share a thought"}</Text></Pressable></View></View> : <Text style={[styles.subtitle, { marginTop: 12, textAlign: "center" }]}>Join the session to share a thought or react to a note.</Text>}
    </View>
  </ScrollView>
  <Modal visible={showChapters} transparent animationType="slide" onRequestClose={() => setShowChapters(false)}><View style={{ flex: 1, justifyContent: "flex-end", backgroundColor: "#20292188" }}><View style={{ maxHeight: "78%", padding: 20, borderTopLeftRadius: 18, borderTopRightRadius: 18, backgroundColor: colors.paper }}><View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}><Text style={{ color: colors.ink, fontFamily: "Georgia", fontSize: 21 }}>Choose your chapter</Text><Pressable onPress={() => setShowChapters(false)}><Text style={{ color: colors.muted, fontSize: 24 }}>×</Text></Pressable></View><ScrollView>{room.chapters.map((chapter) => <Pressable key={chapter.id} onPress={() => void updateChapter(chapter.id)} disabled={busy} style={{ paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: colors.line }}><Text style={{ color: chapter.id === membership?.currentChapterId ? colors.green : colors.ink, fontSize: 13, fontWeight: chapter.id === membership?.currentChapterId ? "700" : "500" }}>Chapter {chapter.position}: {chapter.title}</Text></Pressable>)}</ScrollView></View></View></Modal>
  <Modal visible={editSessionOpen} transparent animationType="fade" onRequestClose={() => setEditSessionOpen(false)}><View style={{ flex: 1, justifyContent: "center", padding: 20, backgroundColor: "#20292188" }}><View style={[styles.card, { padding: 20 }]}><Text style={[styles.title, { fontSize: 22, marginBottom: 14 }]}>Edit session</Text><Text style={styles.label}>Book title</Text><TextInput value={editTitle} onChangeText={setEditTitle} maxLength={200} style={[styles.input, { marginBottom: 12 }]}/><Text style={styles.label}>Author</Text><TextInput value={editAuthor} onChangeText={setEditAuthor} maxLength={200} style={styles.input}/><View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 10, marginTop: 17 }}><Pressable onPress={() => setEditSessionOpen(false)} style={styles.outlineButton}><Text style={styles.outlineText}>Cancel</Text></Pressable><Pressable onPress={saveSession} disabled={busy} style={styles.button}><Text style={styles.buttonText}>{busy ? "Saving…" : "Save changes"}</Text></Pressable></View></View></View></Modal>
  <Modal visible={Boolean(editComment)} transparent animationType="fade" onRequestClose={() => setEditComment(null)}><View style={{ flex: 1, justifyContent: "center", padding: 20, backgroundColor: "#20292188" }}><View style={[styles.card, { padding: 20 }]}><Text style={[styles.title, { fontSize: 22, marginBottom: 12 }]}>Edit your comment</Text><TextInput value={editBody} onChangeText={setEditBody} multiline maxLength={2000} style={[styles.input, { height: 120, paddingTop: 10, textAlignVertical: "top" }]}/><View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 10, marginTop: 15 }}><Pressable onPress={() => setEditComment(null)} style={styles.outlineButton}><Text style={styles.outlineText}>Cancel</Text></Pressable><Pressable onPress={saveComment} disabled={busy} style={styles.button}><Text style={styles.buttonText}>{busy ? "Saving…" : "Save"}</Text></Pressable></View></View></View></Modal>
  </View>;
}

function Avatar({ name, url, size }: { name: string; url: string | null; size: number }) {
  return <View style={{ width: size, height: size, overflow: "hidden", alignItems: "center", justifyContent: "center", borderRadius: size / 2, backgroundColor: "#e5dacb" }}>{url ? <Image source={{ uri: url }} resizeMode="cover" style={{ width: size, height: size }}/> : <Text style={{ color: "#745e4d", fontFamily: "Georgia", fontSize: size * 0.43 }}>{name.slice(0, 1).toUpperCase()}</Text>}</View>;
}
