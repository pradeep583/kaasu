import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { Aurora, Body, Button, ErrorNote, Glass, H1, Row } from "@/components/ui";
import { DEFAULT_SERVER } from "@/lib/api";
import { useSession } from "@/lib/session";
import { Spacing, useTheme } from "@/constants/theme";

function Field({ label, ...props }: { label: string } & React.ComponentProps<typeof TextInput>) {
  const t = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <Body small muted>{label}</Body>
      <Glass radius={14}>
        <TextInput
          {...props}
          accessibilityLabel={label}
          placeholderTextColor={t.ink2}
          style={{ color: t.ink, fontSize: 16, paddingHorizontal: 14, paddingVertical: 13 }}
        />
      </Glass>
    </View>
  );
}

export default function Login() {
  const { signIn } = useSession();
  const t = useTheme();
  const [server, setServer] = useState(DEFAULT_SERVER);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setError(null);
    setBusy(true);
    try {
      await signIn(server, email.trim(), password);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={{ flex: 1 }}>
      <Aurora />
      <SafeAreaView style={{ flex: 1 }}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <ScrollView contentContainerStyle={styles.wrap} keyboardShouldPersistTaps="handled">
            <Row style={{ gap: 10 }}>
              <View style={[styles.mark, { backgroundColor: t.bank }]}><Feather name="book" size={20} color={t.onBank} /></View>
              <H1>Ledgerly</H1>
            </Row>
            <Body muted>Your budget, subscriptions, investments and net worth, from your own statements.</Body>

            <Glass style={{ marginTop: Spacing.three }}>
              <View style={{ padding: Spacing.three, gap: Spacing.three }}>
                <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="emailAddress" />
                <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="password" textContentType="password" onSubmitEditing={() => void submit()} />
                <Field label="Server address" value={server} onChangeText={setServer} autoCapitalize="none" autoCorrect={false} keyboardType="url" />
                <Body small muted>On a real phone, use your computer's address on the same Wi‑Fi, like http://192.168.1.20:4000.</Body>
                <ErrorNote message={error} />
                <Button label="Sign in" icon="log-in" onPress={() => void submit()} loading={busy} disabled={!email || !password} />
              </View>
            </Glass>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexGrow: 1, justifyContent: "center", padding: Spacing.four, gap: Spacing.two },
  mark: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center" },
});
