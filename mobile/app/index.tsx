import { Redirect } from "expo-router";
import { ActivityIndicator, View } from "react-native";
import { useAuth } from "../lib/session-context";
import { colors } from "../lib/theme";

export default function Index() {
  const { user, loading } = useAuth();
  if (loading) return <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.paper }}><ActivityIndicator color={colors.green}/></View>;
  return <Redirect href={user ? "/(app)/(tabs)/sessions" : "/auth"}/>;
}
