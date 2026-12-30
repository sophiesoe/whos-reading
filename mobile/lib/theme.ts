import { StyleSheet } from "react-native";

export const colors = {
  paper: "#faf9f5",
  card: "#fffefa",
  ink: "#364037",
  muted: "#91948b",
  line: "#eae9e1",
  green: "#59745a",
  greenSoft: "#edf1e9",
  gold: "#b88857",
  danger: "#a15d52",
};

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  scroll: { flexGrow: 1, paddingHorizontal: 20, paddingTop: 22, paddingBottom: 36 },
  title: { color: colors.ink, fontFamily: "Georgia", fontSize: 30, lineHeight: 36 },
  subtitle: { marginTop: 6, color: colors.muted, fontSize: 13, lineHeight: 19 },
  eyebrow: { marginBottom: 8, color: colors.muted, fontSize: 10, fontWeight: "700", letterSpacing: 1.2 },
  card: { padding: 15, borderWidth: 1, borderColor: colors.line, borderRadius: 10, backgroundColor: colors.card },
  label: { marginBottom: 7, color: "#646b62", fontSize: 12, fontWeight: "600" },
  input: { minHeight: 44, paddingHorizontal: 12, borderWidth: 1, borderColor: colors.line, borderRadius: 6, backgroundColor: "white", color: colors.ink, fontSize: 14 },
  button: { minHeight: 45, alignItems: "center", justifyContent: "center", paddingHorizontal: 16, borderRadius: 6, backgroundColor: colors.green },
  buttonText: { color: "white", fontSize: 13, fontWeight: "700" },
  outlineButton: { minHeight: 42, alignItems: "center", justifyContent: "center", paddingHorizontal: 13, borderWidth: 1, borderColor: colors.line, borderRadius: 6, backgroundColor: colors.card },
  outlineText: { color: colors.green, fontSize: 12, fontWeight: "600" },
  error: { padding: 11, borderWidth: 1, borderColor: "#ecd4cf", borderRadius: 6, backgroundColor: "#fff7f5", color: colors.danger, fontSize: 12, lineHeight: 17 },
  success: { color: colors.green, fontSize: 12 },
});
