import { Tabs } from "expo-router";
import { Text, type ColorValue } from "react-native";
import { colors } from "../../../lib/theme";

export default function TabLayout() {
  return <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: colors.green, tabBarInactiveTintColor: colors.muted, tabBarStyle: { height: 61, paddingTop: 7, borderTopColor: colors.line, backgroundColor: colors.card }, tabBarLabelStyle: { fontSize: 10, fontWeight: "600" } }}>
    <Tabs.Screen name="sessions" options={{ title: "Reading", tabBarIcon: ({ color, size }) => <TextIcon label="▤" color={color ?? colors.muted} size={size}/> }}/>
    <Tabs.Screen name="account" options={{ title: "Account", tabBarIcon: ({ color, size }) => <TextIcon label="◉" color={color ?? colors.muted} size={size}/> }}/>
  </Tabs>;
}

function TextIcon({ label, color, size }: { label: string; color: ColorValue; size: number }) {
  return <Text style={{ color, fontSize: size }}>{label}</Text>;
}
