import { useCallback, useState } from "react";
import { ActivityIndicator, Alert, Image, Modal, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useFocusEffect, router } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import * as ImageManipulator from "expo-image-manipulator";
import { requireSupabase } from "../../../lib/supabase";
import { useAuth } from "../../../lib/session-context";
import { colors, styles } from "../../../lib/theme";

export default function AccountScreen() {
  const { user } = useAuth();
  const [name, setName] = useState("");
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [previewOpen, setPreviewOpen] = useState(false);

  const loadProfile = useCallback(async () => {
    if (!user) return;
    const { data, error: profileError } = await requireSupabase().from("profiles").select("display_name,avatar_url").eq("id", user.id).maybeSingle();
    if (profileError) setError(profileError.message);
    else if (data) { setName(data.display_name); setAvatarUrl(data.avatar_url); }
    setLoading(false);
  }, [user]);
  useFocusEffect(useCallback(() => { void loadProfile(); }, [loadProfile]));

  async function saveName() {
    if (!user) return;
    const cleanName = name.trim();
    if (cleanName.length < 2 || cleanName.length > 40) { setError("Your name needs to be between 2 and 40 characters."); return; }
    setBusy(true); setError(""); setMessage("");
    const { error: updateError } = await requireSupabase().from("profiles").update({ display_name: cleanName }).eq("id", user.id);
    if (updateError) setError(updateError.message); else { setName(cleanName); setMessage("Your name is saved."); }
    setBusy(false);
  }

  async function chooseAvatar() {
    if (!user) return;
    setError(""); setMessage("");
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) { setError("Allow photo library access to choose a profile picture."); return; }
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: true, aspect: [1, 1], quality: 0.9 });
    if (result.canceled || !result.assets[0]) return;
    const asset = result.assets[0];
    setBusy(true);
    try {
      const supabase = requireSupabase();
      const normalizedImage = await ImageManipulator.manipulateAsync(asset.uri, [], { compress: 0.9, format: ImageManipulator.SaveFormat.JPEG });
      const path = `${user.id}/avatar-${Date.now()}.jpg`;
      const bytes = await (await fetch(normalizedImage.uri)).arrayBuffer();
      const { error: uploadError } = await supabase.storage.from("avatars").upload(path, bytes, { contentType: "image/jpeg", cacheControl: "3600", upsert: false });
      if (uploadError) throw uploadError;
      const nextUrl = supabase.storage.from("avatars").getPublicUrl(path).data.publicUrl;
      const { data, error: updateError } = await supabase.from("profiles").update({ avatar_url: nextUrl }).eq("id", user.id).select("id").maybeSingle();
      if (updateError || !data) {
        await supabase.storage.from("avatars").remove([path]);
        throw updateError ?? new Error("Only your own profile picture can be changed.");
      }
      const previous = avatarUrl ? ownedAvatarPath(avatarUrl, user.id) : null;
      setAvatarUrl(nextUrl); setMessage("Your profile picture is updated.");
      if (previous) {
        const { error: removeError } = await supabase.storage.from("avatars").remove([previous]);
        if (removeError) setMessage("Your picture is updated. The previous image could not be removed.");
      }
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Your profile picture could not be uploaded."); }
    finally { setBusy(false); }
  }

  function ownedAvatarPath(url: string, userId: string) {
    try {
      const path = decodeURIComponent(new URL(url).pathname.split("/object/public/avatars/")[1] ?? "");
      return path.startsWith(`${userId}/`) ? path : null;
    } catch { return null; }
  }

  async function removeAvatar() {
    if (!user) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const supabase = requireSupabase();
      const { data, error: updateError } = await supabase.from("profiles").update({ avatar_url: null }).eq("id", user.id).select("id").maybeSingle();
      if (updateError) throw updateError;
      if (!data) throw new Error("Only your own profile picture can be removed.");
      const oldPath = avatarUrl ? ownedAvatarPath(avatarUrl, user.id) : null;
      setAvatarUrl(null); setMessage("Your profile picture is removed.");
      if (oldPath) {
        const { error: deleteError } = await supabase.storage.from("avatars").remove([oldPath]);
        if (deleteError) setMessage("Your profile picture is removed. Its old image could not be deleted.");
      }
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Your profile picture could not be removed."); }
    finally { setBusy(false); }
  }

  async function signOut() {
    setBusy(true);
    const { error: signOutError } = await requireSupabase().auth.signOut();
    if (signOutError) { setError(signOutError.message); setBusy(false); }
    else router.replace("/auth");
  }

  if (loading) return <View style={[styles.screen, { alignItems: "center", justifyContent: "center" }]}><ActivityIndicator color={colors.green}/></View>;
  return <View style={styles.screen}><ScrollView contentContainerStyle={styles.scroll}>
    <Text style={styles.eyebrow}>YOUR LITTLE CORNER</Text><Text style={styles.title}>Your account.</Text><Text style={[styles.subtitle, { marginBottom: 20 }]}>A name your reading friends will recognize.</Text>
    <View style={styles.card}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14, paddingBottom: 17, borderBottomWidth: 1, borderBottomColor: colors.line, marginBottom: 16 }}>
        <Pressable onPress={() => avatarUrl && setPreviewOpen(true)} accessibilityRole={avatarUrl ? "button" : undefined} accessibilityLabel="View profile picture" style={{ width: 70, height: 70, overflow: "hidden", alignItems: "center", justifyContent: "center", borderRadius: 35, backgroundColor: "#e5dacb" }}>{avatarUrl ? <Image source={{ uri: avatarUrl }} style={{ width: 70, height: 70 }}/> : <Text style={{ color: "#745e4d", fontFamily: "Georgia", fontSize: 27 }}>{name.slice(0, 1).toUpperCase() || "R"}</Text>}</Pressable>
        <View style={{ flex: 1 }}><Text style={{ color: colors.ink, fontFamily: "Georgia", fontSize: 17 }}>Profile picture</Text><Text style={[styles.subtitle, { fontSize: 10, marginTop: 3 }]}>Tap the picture to view it.</Text><View style={{ flexDirection: "row", flexWrap: "wrap", gap: 13, marginTop: 9 }}><Pressable disabled={busy} onPress={() => void chooseAvatar()}><Text style={{ color: colors.green, fontSize: 11, fontWeight: "700" }}>{avatarUrl ? "Choose new" : "Upload picture"}</Text></Pressable>{avatarUrl && <Pressable disabled={busy} onPress={removeAvatar}><Text style={{ color: colors.danger, fontSize: 11, fontWeight: "600" }}>Remove</Text></Pressable>}</View></View>
      </View>
      <Text style={styles.label}>Display name</Text><TextInput style={styles.input} value={name} onChangeText={setName} maxLength={40}/>
      {error ? <Text style={[styles.error, { marginTop: 12 }]}>{error}</Text> : null}{message ? <Text style={[styles.success, { marginTop: 12 }]}>{message}</Text> : null}
      <Pressable disabled={busy} onPress={saveName} style={[styles.button, { marginTop: 16, opacity: busy ? 0.6 : 1 }]}>{busy ? <ActivityIndicator color="white"/> : <Text style={styles.buttonText}>Save changes</Text>}</Pressable>
    </View>
    <Pressable onPress={signOut} disabled={busy} style={[styles.outlineButton, { marginTop: 14 }]}><Text style={{ color: colors.danger, fontSize: 12, fontWeight: "700" }}>Sign out</Text></Pressable>
  </ScrollView>
  <Modal visible={previewOpen && Boolean(avatarUrl)} transparent animationType="fade" onRequestClose={() => setPreviewOpen(false)}><Pressable onPress={() => setPreviewOpen(false)} style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 24, backgroundColor: "#202921cc" }}><Image source={{ uri: avatarUrl ?? undefined }} resizeMode="contain" style={{ width: "100%", height: "70%" }}/></Pressable></Modal>
  </View>;
}
