import { useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { router } from "expo-router";
import { requireSupabase } from "../../../lib/supabase";
import { colors, styles } from "../../../lib/theme";

export default function CreateSessionScreen() {
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [chapters, setChapters] = useState([""]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    setError("");
    const cleanTitle = title.trim();
    const cleanAuthor = author.trim();
    const chapterTitles = chapters.map((chapter) => chapter.trim()).filter(Boolean);
    if (!cleanTitle || !cleanAuthor || chapterTitles.length === 0) { setError("Add a title, an author, and at least one chapter."); return; }
    if (cleanTitle.length > 200 || cleanAuthor.length > 200 || chapterTitles.length > 100 || chapterTitles.some((chapter) => chapter.length > 120)) { setError("Check the character limits and keep your chapter list to 100 or fewer."); return; }
    setBusy(true);
    try {
      const { data, error: createError } = await requireSupabase().rpc("create_session", { title: cleanTitle, author: cleanAuthor, chapter_titles: chapterTitles });
      if (createError) throw createError;
      if (!data) throw new Error("The session could not be created.");
      router.replace({ pathname: "/(app)/sessions/[id]", params: { id: data } });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The session could not be created.");
    } finally { setBusy(false); }
  }

  return <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === "ios" ? "padding" : undefined}><ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
    <Pressable onPress={() => router.back()} style={{ marginBottom: 19 }}><Text style={{ color: colors.green, fontSize: 12, fontWeight: "600" }}>← Back to reading</Text></Pressable>
    <Text style={styles.eyebrow}>START A READING CIRCLE</Text><Text style={styles.title}>What are we reading?</Text><Text style={[styles.subtitle, { marginBottom: 20 }]}>Add the book and its chapters in reading order.</Text>
    <View style={styles.card}>
      <FormField label="Book title" value={title} onChangeText={setTitle} maxLength={200} placeholder="The book title"/>
      <FormField label="Author" value={author} onChangeText={setAuthor} maxLength={200} placeholder="Author name"/>
      <View style={{ marginTop: 19, marginBottom: 10, flexDirection: "row", justifyContent: "space-between" }}><Text style={styles.label}>Chapters</Text><Text style={{ color: colors.muted, fontSize: 11 }}>{chapters.length} / 100</Text></View>
      {chapters.map((chapter, index) => <View key={index} style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 8 }}><Text style={{ width: 25, color: colors.gold, fontFamily: "Georgia", fontSize: 12 }}>{String(index + 1).padStart(2, "0")}</Text><TextInput style={[styles.input, { flex: 1 }]} value={chapter} onChangeText={(value) => setChapters((current) => current.map((item, itemIndex) => itemIndex === index ? value : item))} maxLength={120} placeholder={`Chapter ${index + 1} title`} placeholderTextColor="#a3a59c"/><Pressable disabled={chapters.length < 2} onPress={() => setChapters((current) => current.filter((_, itemIndex) => itemIndex !== index))} style={{ width: 30, alignItems: "center" }}><Text style={{ color: chapters.length < 2 ? "#c5c5bc" : colors.danger, fontSize: 22 }}>×</Text></Pressable></View>)}
      {chapters.length < 100 && <Pressable onPress={() => setChapters((current) => [...current, ""])} style={{ paddingVertical: 11 }}><Text style={{ color: colors.green, fontSize: 12, fontWeight: "600" }}>＋ Add another chapter</Text></Pressable>}
      {error ? <Text style={[styles.error, { marginTop: 8 }]}>{error}</Text> : null}
      <Pressable onPress={submit} disabled={busy} style={[styles.button, { marginTop: 16, opacity: busy ? 0.65 : 1 }]}>{busy ? <ActivityIndicator color="white"/> : <Text style={styles.buttonText}>Create reading session</Text>}</Pressable>
      <Text style={{ marginTop: 12, color: colors.muted, fontSize: 11, textAlign: "center" }}>You’ll join automatically and start at “Not started.”</Text>
    </View>
  </ScrollView></KeyboardAvoidingView>;
}

function FormField({ label, ...props }: { label: string; value: string; onChangeText: (value: string) => void; maxLength: number; placeholder: string }) {
  return <View style={{ marginTop: 11 }}><Text style={styles.label}>{label}</Text><TextInput {...props} style={styles.input} placeholderTextColor="#a3a59c"/></View>;
}
