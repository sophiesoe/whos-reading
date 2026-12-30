import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import type { EmailOtpType } from "@supabase/supabase-js";
import { useAuth } from "../../lib/session-context";
import { requireSupabase } from "../../lib/supabase";
import { colors, styles } from "../../lib/theme";

const emailOtpTypes = new Set<EmailOtpType>(["signup", "invite", "magiclink", "recovery", "email_change", "email"]);

export default function AuthCallbackScreen() {
  const params = useLocalSearchParams<{ code?: string; token_hash?: string; type?: string; error_description?: string }>();
  const { user } = useAuth();
  const [error, setError] = useState("");
  const completed = useRef(false);

  useEffect(() => {
    if (completed.current) return;
    completed.current = true;
    void (async () => {
      if (params.error_description) { setError(params.error_description); return; }
      const supabase = requireSupabase();
      if (params.code) {
        const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(params.code);
        if (exchangeError) setError(exchangeError.message);
        else router.replace("/(app)/(tabs)/sessions");
        return;
      }
      if (params.token_hash && params.type && emailOtpTypes.has(params.type as EmailOtpType)) {
        const { error: verifyError } = await supabase.auth.verifyOtp({ token_hash: params.token_hash, type: params.type as EmailOtpType });
        if (verifyError) setError(verifyError.message);
        else router.replace("/(app)/(tabs)/sessions");
        return;
      }
      if (user) router.replace("/(app)/(tabs)/sessions");
      else setError("This sign-in link is missing its verification code or has expired.");
    })().catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Could not complete sign in."));
  }, [params.code, params.error_description, params.token_hash, params.type, user]);

  if (!error) return <View style={[styles.screen, { alignItems: "center", justifyContent: "center", gap: 12 }]}><ActivityIndicator color={colors.green}/><Text style={styles.subtitle}>Finishing sign in…</Text></View>;
  return <View style={[styles.screen, { justifyContent: "center", padding: 24, gap: 15 }]}><Text style={styles.title}>Sign-in link issue</Text><Text style={styles.error}>{error}</Text><Pressable style={styles.button} onPress={() => router.replace("/auth")}><Text style={styles.buttonText}>Back to sign in</Text></Pressable></View>;
}
