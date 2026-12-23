import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { ScrollView, StyleSheet, Text } from "react-native";
import type { AppAddedRecipe } from "@/lib/app-api-types";
import { Button, ErrorText, Field } from "~/components/ui";
import { errorMessage, request } from "~/lib/api";
import { useSession } from "~/lib/session";
import { serif, useColors } from "~/theme";

export default function AddRecipe() {
  const c = useColors();
  const router = useRouter();
  const { session } = useSession();
  const { bookId } = useLocalSearchParams<{ bookId: string }>();
  const [url, setUrl] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function add() {
    setPending(true);
    setError(null);
    try {
      const { recipeId } = await request<AppAddedRecipe>(
        `books/${encodeURIComponent(bookId)}/recipes`,
        { token: session?.token, body: { url: url.trim() } },
      );
      router.dismiss();
      router.push({ pathname: "/recipes/[recipeId]", params: { recipeId } });
    } catch (err) {
      setError(errorMessage(err));
      setPending(false);
    }
  }

  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.page}>
      <Text accessibilityRole="header" style={{ fontFamily: serif, fontSize: 28, color: c.ink }}>
        Add a recipe
      </Text>
      <Text style={{ color: c.muted, fontSize: 16, lineHeight: 22 }}>
        Paste a link to a recipe. Its ingredients, steps and photo are saved to your book.
      </Text>
      <Field
        label="Recipe link"
        value={url}
        onChangeText={setUrl}
        placeholder="https://"
        autoCapitalize="none"
        autoCorrect={false}
        autoFocus
        inputMode="url"
        returnKeyType="go"
        onSubmitEditing={() => {
          if (url.trim() && !pending) add();
        }}
      />
      {error && <ErrorText>{error}</ErrorText>}
      <Button
        title={pending ? "Reading the recipe…" : "Add recipe"}
        pending={pending}
        disabled={!url.trim()}
        onPress={add}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 24, gap: 16, width: "100%", maxWidth: 520, alignSelf: "center" },
});
