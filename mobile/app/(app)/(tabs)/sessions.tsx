import { useCallback, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, RefreshControl, Text, TextInput, View } from "react-native";
import { useFocusEffect, router } from "expo-router";
import { requireSupabase } from "../../../lib/supabase";
import { useAuth } from "../../../lib/session-context";
import { colors, styles } from "../../../lib/theme";

type SessionCard = { id: string; title: string; author: string; created_at: string; creator_id: string | null; creator: string; chapterCount: number; memberCount: number; joined: boolean; currentChapter: string };
type Filter = "Discover" | "Created" | "Joined";

export default function SessionsScreen() {
  const { user } = useAuth();
  const [sessions, setSessions] = useState<SessionCard[]>([]);
  const [filter, setFilter] = useState<Filter>("Discover");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async (pull = false) => {
    if (!user) return;
    if (pull) setRefreshing(true); else setLoading(true);
    setError("");
    try {
      const supabase = requireSupabase();
      const [{ data, error: sessionError }, { data: mine, error: membershipsError }] = await Promise.all([
        supabase.from("sessions").select("id,title,author,created_at,creator_id,chapters(id,title,position),memberships(user_id,current_chapter_id)").order("created_at", { ascending: false }).limit(50),
        supabase.from("memberships").select("session_id,current_chapter_id").eq("user_id", user.id),
      ]);
      if (sessionError) throw sessionError;
      if (membershipsError) throw membershipsError;
      const creatorIds = [...new Set((data ?? []).map((item) => item.creator_id).filter((id): id is string => Boolean(id)))];
      const { data: profiles, error: profileError } = creatorIds.length ? await supabase.from("profiles").select("id,display_name").in("id", creatorIds) : { data: [], error: null };
      if (profileError) throw profileError;
      const names = new Map((profiles ?? []).map((profile) => [profile.id, profile.display_name]));
      const membership = new Map((mine ?? []).map((item) => [item.session_id, item.current_chapter_id]));
      const cards = (data ?? []).map((item) => {
        const currentChapterId = membership.get(item.id);
        const currentChapter = item.chapters.find((chapter) => chapter.id === currentChapterId)?.title;
        return { id: item.id, title: item.title, author: item.author, created_at: item.created_at, creator_id: item.creator_id, creator: item.creator_id ? names.get(item.creator_id) ?? "Deleted member" : "Deleted member", chapterCount: item.chapters.length, memberCount: item.memberships.length, joined: membership.has(item.id), currentChapter: currentChapter ?? "Not started" };
      });
      setSessions(cards);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Reading sessions could not be loaded.");
    } finally { setLoading(false); setRefreshing(false); }
  }, [user]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const filtered = sessions.filter((item) => {
    const matchesFilter = filter === "Discover" || (filter === "Created" ? item.creator_id === user?.id : item.joined && item.creator_id !== user?.id);
    const needle = search.trim().toLowerCase();
    return matchesFilter && (!needle || item.title.toLowerCase().includes(needle) || item.author.toLowerCase().includes(needle));
  });

  return <View style={styles.screen}>
    <FlatList data={filtered} keyExtractor={(item) => item.id} contentContainerStyle={{ ...styles.scroll, paddingTop: 21, gap: 12 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} tintColor={colors.green}/>} ListHeaderComponent={<>
      <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}><View style={{ flex: 1 }}><Text style={styles.eyebrow}>YOUR READING CIRCLE</Text><Text style={[styles.title, { fontSize: 31 }]}>Stories bring us together.</Text><Text style={[styles.subtitle, { marginBottom: 18 }]}>See what everyone’s reading, or start a new session.</Text></View><Pressable onPress={() => router.push("/(app)/sessions/new")} style={[styles.button, { minHeight: 40, paddingHorizontal: 12 }]}><Text style={[styles.buttonText, { fontSize: 11 }]}>＋ Start</Text></Pressable></View>
      <TextInput style={[styles.input, { marginBottom: 13 }]} value={search} onChangeText={setSearch} placeholder="Search titles or authors" placeholderTextColor="#a3a59c" returnKeyType="search"/>
      <View style={{ flexDirection: "row", gap: 22, borderBottomWidth: 1, borderBottomColor: colors.line, marginBottom: 4 }}>{(["Discover", "Created", "Joined"] as Filter[]).map((item) => <Pressable key={item} onPress={() => setFilter(item)} style={{ paddingVertical: 10, borderBottomWidth: 2, borderBottomColor: filter === item ? colors.green : "transparent" }}><Text style={{ color: filter === item ? colors.green : colors.muted, fontSize: 12, fontWeight: filter === item ? "700" : "500" }}>{item}</Text></Pressable>)}</View>
      {error ? <Text style={[styles.error, { marginTop: 10 }]}>{error}</Text> : null}
      {loading ? <ActivityIndicator style={{ marginTop: 34 }} color={colors.green}/> : null}
    </>} renderItem={({ item, index }) => <Pressable onPress={() => router.push({ pathname: "/(app)/sessions/[id]", params: { id: item.id } })} style={[styles.card, { marginTop: 3 }]}>
      <View style={{ height: 7, marginHorizontal: -15, marginTop: -15, marginBottom: 13, borderTopLeftRadius: 10, borderTopRightRadius: 10, backgroundColor: ["#c58769", "#77917a", "#7c90a1", "#bc9a6b"][index % 4] }}/>
      <Text style={styles.eyebrow}>{item.chapterCount} CHAPTERS · {item.memberCount} {item.memberCount === 1 ? "READER" : "READERS"}</Text>
      <Text numberOfLines={2} style={{ color: colors.ink, fontFamily: "Georgia", fontSize: 20, lineHeight: 25 }}>{item.title}</Text>
      <Text style={[styles.subtitle, { marginTop: 3 }]}>by {item.author}</Text>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 15, paddingTop: 11, borderTopWidth: 1, borderTopColor: colors.line }}><Text style={{ color: colors.muted, fontSize: 11 }}>Started by {item.creator}</Text><Text style={{ color: colors.green, fontSize: 12, fontWeight: "700" }}>{item.joined ? item.currentChapter : "Open →"}</Text></View>
    </Pressable>} ListEmptyComponent={!loading ? <View style={[styles.card, { alignItems: "center", marginTop: 20, paddingVertical: 30 }]}><Text style={{ color: colors.ink, fontFamily: "Georgia", fontSize: 18 }}>{search ? "No matching sessions." : "The shelves are quiet."}</Text><Text style={[styles.subtitle, { textAlign: "center" }]}>{search ? "Try another title or author." : "Start the first reading circle."}</Text></View> : undefined}/>
  </View>;
}
