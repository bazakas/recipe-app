import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { FlatList, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { AppBookRecipes } from "@/lib/app-api-types";
import { AccountButton, HeaderButton, headerRight } from "~/components/header";
import { RecipeRow } from "~/components/recipe-row";
import { OfflineNote, Placeholder, SearchField } from "~/components/ui";
import { useApi } from "~/lib/use-api";
import { useDebounced } from "~/lib/use-debounced";
import { serif, useColors } from "~/theme";

export default function Book() {
  const c = useColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { bookId } = useLocalSearchParams<{ bookId: string }>();
  const [text, setText] = useState("");
  const [tag, setTag] = useState("");
  const query = useDebounced(text.trim());

  const filters = [query && `q=${encodeURIComponent(query)}`, tag && `tag=${encodeURIComponent(tag)}`]
    .filter(Boolean)
    .join("&");
  const { data, error, offline, settled, refreshing, refresh } = useApi<AppBookRecipes>(
    `books/${encodeURIComponent(bookId)}${filters && `?${filters}`}`,
  );
  const canAdd = data != null && data.role !== "viewer";

  return (
    <View style={{ flex: 1 }}>
      <Stack.Screen
        options={{
          ...headerRight(
            <>
              {canAdd && (
                <HeaderButton
                  title="Add"
                  onPress={() => router.push({ pathname: "/add", params: { bookId } })}
                />
              )}
              <AccountButton />
            </>,
          ),
        }}
      />
      {!data ? (
        <Placeholder error={error} onRetry={refresh} />
      ) : (
        <>
          <View style={styles.search}>
            <Text accessibilityRole="header" style={[styles.title, { color: c.ink }]}>
              {data.name}
            </Text>
            <SearchField label="Search this book" value={text} onChangeText={setText} />
          </View>
          {data.tags.length > 0 && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              style={styles.tagBar}
              contentContainerStyle={styles.tags}
            >
              {data.tags.map((t) => {
                const on = t === tag;
                return (
                  <Pressable
                    key={t}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    onPress={() => setTag(on ? "" : t)}
                    style={[
                      styles.tag,
                      {
                        backgroundColor: on ? c.accent : c.surface,
                        borderColor: on ? c.accent : c.line,
                      },
                    ]}
                  >
                    <Text style={{ color: on ? c.accentFg : c.muted, fontSize: 14 }}>{t}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          )}
          <FlatList
            data={data.recipes}
            keyExtractor={(r) => r.id}
            renderItem={({ item }) => (
              <RecipeRow
                recipe={item}
                detail={[
                  item.totalTime,
                  `${item.ingredientCount} ${item.ingredientCount === 1 ? "ingredient" : "ingredients"}`,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              />
            )}
            contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 24 }]}
            keyboardShouldPersistTaps="handled"
            refreshing={refreshing}
            onRefresh={refresh}
            ListHeaderComponent={
              error ? (
                offline && settled && !filters ? (
                  <OfflineNote message={error} />
                ) : (
                  <Text style={{ color: c.muted, fontSize: 14 }}>{error}</Text>
                )
              ) : undefined
            }
            ListEmptyComponent={
              settled ? (
                <Text style={[styles.empty, { color: c.muted }]}>
                  {filters ? "No recipes match." : "No recipes in this book yet."}
                </Text>
              ) : undefined
            }
          />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  search: {
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 12,
    gap: 12,
    width: "100%",
    maxWidth: 720,
    alignSelf: "center",
  },
  title: { fontFamily: serif, fontSize: 28, lineHeight: 34 },
  tagBar: { flexGrow: 0, width: "100%", maxWidth: 720, alignSelf: "center" },
  tags: { paddingHorizontal: 16, paddingBottom: 12, gap: 8 },
  tag: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  list: { paddingHorizontal: 16, gap: 12, width: "100%", maxWidth: 720, alignSelf: "center" },
  empty: { fontSize: 16, textAlign: "center", padding: 24 },
});
