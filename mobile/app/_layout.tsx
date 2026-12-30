import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { AuthProvider } from "../lib/session-context";

export default function RootLayout() {
  return <SafeAreaProvider><SafeAreaView style={{ flex: 1, backgroundColor: "#faf9f5" }} edges={["top"]}><AuthProvider><StatusBar style="dark"/><Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: "#faf9f5" } }}/></AuthProvider></SafeAreaView></SafeAreaProvider>;
}
