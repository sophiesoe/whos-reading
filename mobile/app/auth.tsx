import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, type TextInputProps, View } from "react-native";
import { Redirect } from "expo-router";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import { requireSupabase } from "../lib/supabase";
import { useAuth } from "../lib/session-context";
import { colors, styles } from "../lib/theme";

WebBrowser.maybeCompleteAuthSession();

export default function AuthScreen() {
  const { user } = useAuth();
  const [isSignUp, setIsSignUp] = useState(false);
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const completedCode = useRef("");

  useEffect(() => {
    const subscription = Linking.addEventListener("url", ({ url }) => { void completeAuth(url); });
    return () => subscription.remove();
  }, []);

  if (user) return <Redirect href="/(app)/(tabs)/sessions"/>;

  async function completeAuth(url: string) {
    try {
      const parsed = new URL(url);
      const code = parsed.searchParams.get("code");
      const providerError = parsed.searchParams.get("error_description") ?? parsed.searchParams.get("error");
      if (providerError) { setError(providerError); return; }
      if (code) {
        if (completedCode.current === code) return;
        completedCode.current = code;
        const { error: exchangeError } = await requireSupabase().auth.exchangeCodeForSession(code);
        if (exchangeError) { completedCode.current = ""; setError(exchangeError.message); }
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not finish sign in.");
    }
  }

  async function submit() {
    setError(""); setMessage("");
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) { setError("Enter your email and password."); return; }
    if (isSignUp && (displayName.trim().length < 2 || displayName.trim().length > 40)) { setError("Your name needs to be between 2 and 40 characters."); return; }
    setBusy(true);
    try {
      const supabase = requireSupabase();
      if (isSignUp) {
        const { data, error: authError } = await supabase.auth.signUp({ email: cleanEmail, password, options: { data: { display_name: displayName.trim() }, emailRedirectTo: Linking.createURL("auth/callback") } });
        if (authError) throw authError;
        if (!data.session) setMessage("Check your email to confirm your account, then come back to sign in.");
      } else {
        const { error: authError } = await supabase.auth.signInWithPassword({ email: cleanEmail, password });
        if (authError) throw authError;
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not sign in.");
    } finally { setBusy(false); }
  }

  async function signInWithGoogle() {
    setError(""); setMessage(""); setBusy(true);
    try {
      const supabase = requireSupabase();
      const redirectTo = Linking.createURL("auth/callback");
      const { data, error: authError } = await supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo, skipBrowserRedirect: true } });
      if (authError) throw authError;
      if (!data.url) throw new Error("Google sign in did not return an authorization URL.");
      const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
      if (result.type === "success") await completeAuth(result.url);
      else if (result.type === "cancel" || result.type === "dismiss") setMessage("Sign in was cancelled.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not sign in with Google.");
    } finally { setBusy(false); }
  }

  return <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === "ios" ? "padding" : undefined}><ScrollView contentContainerStyle={{ ...styles.scroll, justifyContent: "center", paddingTop: 44 }} keyboardShouldPersistTaps="handled">
    <Text style={styles.eyebrow}>A SHARED READING CIRCLE</Text>
    <Text style={[styles.title, { fontSize: 37, lineHeight: 43 }]}>{isSignUp ? "Join the story." : "Welcome back."}</Text>
    <Text style={[styles.subtitle, { marginBottom: 23 }]}>{isSignUp ? "Make a little room for good books." : "Pick up where your reading friends are."}</Text>
    <View style={styles.card}>
      <Pressable style={[styles.outlineButton, { flexDirection: "row", gap: 10, marginBottom: 16 }]} onPress={signInWithGoogle} disabled={busy}><Text style={{ color: "#4285f4", fontWeight: "800", fontSize: 16 }}>G</Text><Text style={styles.outlineText}>Continue with Google</Text></Pressable>
      <Text style={{ alignSelf: "center", marginBottom: 3, color: colors.muted, fontSize: 10 }}>OR USE EMAIL</Text>
      {isSignUp && <Field label="Display name" value={displayName} onChangeText={setDisplayName} autoCapitalize="words" maxLength={40}/>}
      <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email"/>
      <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete={isSignUp ? "new-password" : "current-password"}/>
      {error ? <Text style={[styles.error, { marginTop: 12 }]}>{error}</Text> : null}
      {message ? <Text style={[styles.success, { marginTop: 12 }]}>{message}</Text> : null}
      <Pressable style={[styles.button, { marginTop: 17, opacity: busy ? 0.65 : 1 }]} onPress={submit} disabled={busy}>{busy ? <ActivityIndicator color="white"/> : <Text style={styles.buttonText}>{isSignUp ? "Create account" : "Sign in"}</Text>}</Pressable>
      <Pressable style={{ alignSelf: "center", marginTop: 17 }} onPress={() => { setIsSignUp((current) => !current); setError(""); setMessage(""); }}><Text style={{ color: colors.muted, fontSize: 12 }}>{isSignUp ? "Already have an account? " : "New here? "}<Text style={{ color: colors.green, fontWeight: "700" }}>{isSignUp ? "Sign in" : "Create an account"}</Text></Text></Pressable>
    </View>
    {!requireEnvironment() && <Text style={{ marginTop: 14, color: colors.danger, fontSize: 11, textAlign: "center" }}>Set up mobile/.env before connecting to Supabase.</Text>}
  </ScrollView></KeyboardAvoidingView>;
}

function requireEnvironment() {
  return Boolean(process.env.EXPO_PUBLIC_SUPABASE_URL && process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
}

function Field(props: { label: string } & TextInputProps) {
  const { label, ...inputProps } = props;
  return <View style={{ marginTop: 13 }}><Text style={styles.label}>{label}</Text><TextInput {...inputProps} style={styles.input} placeholderTextColor="#a3a59c"/></View>;
}
