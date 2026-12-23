import { useState } from "react";
import { KeyboardAvoidingView, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { AppSession } from "@/lib/app-api-types";
import { Button, ErrorText, Field } from "~/components/ui";
import { errorMessage, request } from "~/lib/api";
import { useSession } from "~/lib/session";
import { signInOnWebsite } from "~/lib/web-sign-in";
import { serif, useColors } from "~/theme";

export default function SignIn() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { signIn } = useSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState<"password" | "website" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run(kind: "password" | "website", start: () => Promise<AppSession | null>) {
    setPending(kind);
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
        <Button
          title="Use Google or create an account"
          kind="secondary"
          pending={pending === "website"}
          disabled={pending !== null}
          onPress={() => run("website", signInOnWebsite)}
        />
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
  title: { fontFamily: serif, fontSize: 38 },
});
