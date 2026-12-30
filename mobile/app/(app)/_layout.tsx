import { Redirect, Stack } from "expo-router";
import { ActivityIndicator, View } from "react-native";
import { useAuth } from "../../lib/session-context";
import { colors } from "../../lib/theme";

export default function AppLayout() {
  const { user, loading } = useAuth();
  if (loading) return <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.paper }}><ActivityIndicator color={colors.green}/></View>;
  if (!user) return <Redirect href="/auth"/>;
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.paper } }}/>;
}
