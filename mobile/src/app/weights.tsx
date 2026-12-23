import { useState } from "react";
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { AppWeight, AppWeights } from "@/lib/app-api-types";
import { Button, ErrorText, Field, OfflineNote, Placeholder } from "~/components/ui";
import { errorMessage, request } from "~/lib/api";
import { useSession } from "~/lib/session";
import { useApi } from "~/lib/use-api";
import { serif, useColors } from "~/theme";

/** The person's own grams per cup, used wherever recipes convert to grams. */
export default function Weights() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { session } = useSession();
  const { data, error: loadError, offline, refresh } = useApi<AppWeights>("weights");
  const [name, setName] = useState("");
  const [grams, setGrams] = useState("");
  const [pending, setPending] = useState<string | null>(null); // "add", or a weight's id
  const [error, setError] = useState<string | null>(null);

  async function run(what: string, change: () => Promise<unknown>) {
    setPending(what);
    setError(null);
    try {
      await change();
      await refresh();
    } catch (err) {
      setError(errorMessage(err));
    }
    setPending(null);
  }

  const add = () =>
    run("add", async () => {
      // Some keyboards type a decimal comma.
      const gramsPerCup = Number(grams.replace(",", "."));
      await request("weights", { token: session?.token, body: { name, gramsPerCup } });
      setName("");
      setGrams("");
    });

  const remove = (weight: AppWeight) =>
    run(weight.id, () =>
      request(`weights/${encodeURIComponent(weight.id)}`, {
        token: session?.token,
        method: "DELETE",
      }),
    );

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.page, { paddingBottom: insets.bottom + 32 }]}
      >
        <Text accessibilityRole="header" style={[styles.title, { color: c.ink }]}>
          Custom weights
        </Text>
        <Text style={{ color: c.muted, fontSize: 15, lineHeight: 21 }}>
          Your own grams per cup, for ingredients that aren’t on the King Arthur chart or that you
          measure differently. They’re used in all your books.
        </Text>
        <Field label="Ingredient" value={name} onChangeText={setName} placeholder="Matcha powder" />
        <Field
          label="Grams per cup"
          value={grams}
          onChangeText={setGrams}
          placeholder="120"
          inputMode="decimal"
        />
        {error && <ErrorText>{error}</ErrorText>}
        <Button
          title="Add weight"
          pending={pending === "add"}
          disabled={pending !== null || !name.trim() || !grams.trim()}
          onPress={add}
        />

        {offline && loadError && <OfflineNote message={loadError} />}
        {!data ? (
          <Placeholder error={loadError} onRetry={refresh} />
        ) : data.weights.length === 0 ? (
          <Text style={{ color: c.muted, fontSize: 16 }}>No custom weights yet.</Text>
        ) : (
          <View style={[styles.list, { backgroundColor: c.surface, borderColor: c.line }]}>
            {data.weights.map((w, i) => (
              <View
                key={w.id}
                style={[styles.weight, { borderColor: c.line, borderTopWidth: i === 0 ? 0 : 1 }]}
              >
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={{ color: c.ink, fontSize: 16 }}>{w.name}</Text>
                  <Text style={{ color: c.muted, fontSize: 14 }}>{w.gramsPerCup} g per cup</Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Remove ${w.name}`}
                  disabled={pending !== null}
                  hitSlop={12}
                  onPress={() => remove(w)}
                >
                  <Text style={{ color: c.hot, fontSize: 15, opacity: pending === w.id ? 0.5 : 1 }}>
                    Remove
                  </Text>
                </Pressable>
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  page: {
    padding: 20,
    paddingTop: 4,
    gap: 16,
    width: "100%",
    maxWidth: 560,
    alignSelf: "center",
  },
  title: { fontFamily: serif, fontSize: 28, lineHeight: 34 },
  list: { borderWidth: 1, borderRadius: 12 },
  weight: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14 },
});
