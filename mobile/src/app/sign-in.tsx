import { useState } from "react";
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { AppSession } from "@/lib/app-api-types";
import { Button, ErrorText, Field } from "~/components/ui";
import { errorMessage, request } from "~/lib/api";
import { useSession } from "~/lib/session";
import { signInOnWebsite } from "~/lib/web-sign-in";
import { serif, useColors } from "~/theme";

type Method = "password" | "google" | "create-account";

export default function SignIn() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { signIn } = useSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState<Method | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run(method: Method, start: () => Promise<AppSession | null>) {
    setPending(method);
    setError(null);
    try {
      const session = await start();
      if (session) await signIn(session);
    } catch (err) {
      setError(errorMessage(err));
    }
    setPending(null);
  }

  const withPassword = () => {
    if (!email.trim() || !password) {
      setError("Enter your email and password.");
      return;
    }
    run("password", () =>
      request<AppSession>("session", { body: { email: email.trim(), password } }),
    );
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.page,
          { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 },
        ]}
      >
        <View style={styles.heading}>
          <Text accessibilityRole="header" style={[styles.title, { color: c.ink }]}>
            Recipe Box
          </Text>
          <Text style={{ color: c.muted, fontSize: 16 }}>Sign in to your recipe books.</Text>
        </View>
        <Field
          label="Email"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoComplete="email"
          autoCorrect={false}
          keyboardType="email-address"
          textContentType="username"
        />
        <Field
          label="Password"
          value={password}
          onChangeText={setPassword}
          autoComplete="current-password"
          secureTextEntry
          textContentType="password"
          returnKeyType="go"
          onSubmitEditing={withPassword}
        />
        {error && <ErrorText>{error}</ErrorText>}
        <Button
          title="Sign in"
          pending={pending === "password"}
          disabled={pending !== null}
          onPress={withPassword}
        />
        <View style={styles.or}>
          <View style={[styles.line, { backgroundColor: c.line }]} />
          <Text style={{ color: c.muted, fontSize: 13 }}>or</Text>
          <View style={[styles.line, { backgroundColor: c.line }]} />
        </View>
        <Button
          title="Sign in with Google"
          kind="secondary"
          icon={require("../../assets/google.png")}
          pending={pending === "google"}
          disabled={pending !== null}
          onPress={() => run("google", () => signInOnWebsite("google"))}
        />
        <View style={styles.create}>
          <Text style={{ color: c.muted, fontSize: 16 }}>Don’t have an account?</Text>
          <Pressable
            accessibilityRole="button"
            disabled={pending !== null}
            hitSlop={12}
            onPress={() => run("create-account", () => signInOnWebsite("create-account"))}
          >
            <Text style={{ color: c.accent, fontSize: 16, fontWeight: "600" }}>Create one</Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  page: {
    flexGrow: 1,
    justifyContent: "center",
    gap: 16,
    paddingHorizontal: 24,
    width: "100%",
    maxWidth: 460,
    alignSelf: "center",
  },
  heading: { alignItems: "center", gap: 8, marginBottom: 16 },
  or: { flexDirection: "row", alignItems: "center", gap: 12 },
  line: { flex: 1, height: 1 },
  create: { flexDirection: "row", justifyContent: "center", gap: 6, marginTop: 8 },
  title: { fontFamily: serif, fontSize: 38 },
});
