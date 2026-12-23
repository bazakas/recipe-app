import { Link } from "expo-router";
import { useCallback, useState } from "react";
import { FlatList, Keyboard, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { AppBook, AppBooks, AppSearchResults } from "@/lib/app-api-types";
import { RecipeRow } from "~/components/recipe-row";
import { Cover, OfflineNote, Placeholder, SearchField } from "~/components/ui";
import { useOnGoHome } from "~/lib/go-home";
import { useApi } from "~/lib/use-api";
import { useDebounced } from "~/lib/use-debounced";
import { serif, useColors } from "~/theme";

export default function Books() {
  const c = useColors();
  const [text, setText] = useState("");
  const query = useDebounced(text.trim());
  useOnGoHome(
    useCallback(() => {
      setText("");
      Keyboard.dismiss();
    }, []),
  );

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.search}>
        <Text accessibilityRole="header" style={[styles.title, { color: c.ink }]}>
          Your recipe books
        </Text>
        <SearchField label="Search all recipes" value={text} onChangeText={setText} />
      </View>
      {text.trim() && query ? <Results query={query} /> : <BookList />}
    </View>
  );
}

function BookList() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { data, error, offline, refreshing, refresh } = useApi<AppBooks>("books");
  if (!data) return <Placeholder error={error} onRetry={refresh} />;
  return (
    <FlatList
      data={data.books}
      keyExtractor={(b) => b.id}
      renderItem={({ item }) => <BookRow book={item} />}
      contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 24 }]}
      refreshing={refreshing}
      onRefresh={refresh}
      ListHeaderComponent={offline && error ? <OfflineNote message={error} /> : undefined}
      ListEmptyComponent={
        <Text style={[styles.empty, { color: c.muted }]}>
          You don’t have any books yet. Create one on the website and it will show up here.
        </Text>
      }
    />
  );
}

function BookRow({ book }: { book: AppBook }) {
  const c = useColors();
  const recipes = `${book.recipeCount} ${book.recipeCount === 1 ? "recipe" : "recipes"}`;
  return (
    <Link href={{ pathname: "/books/[bookId]", params: { bookId: book.id } }} asChild>
      <Pressable
        accessibilityRole="link"
        style={StyleSheet.flatten([styles.book, { backgroundColor: c.surface, borderColor: c.line }])}
      >
        <Cover uri={book.coverImage ?? book.fallbackImage} name={book.name} style={styles.cover} />
        <View style={{ padding: 14, gap: 4 }}>
          <Text numberOfLines={2} style={{ fontFamily: serif, fontSize: 22, color: c.ink }}>
            {book.name}
          </Text>
          <Text style={{ fontSize: 14, color: c.muted }}>
            {recipes}
            {book.memberCount > 1 && ` · Shared by ${book.memberCount} people`}
          </Text>
        </View>
      </Pressable>
    </Link>
  );
}

function Results({ query }: { query: string }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { data, error, settled, refresh } = useApi<AppSearchResults>(
    `search?q=${encodeURIComponent(query)}`,
  );
  if (!data) return <Placeholder error={error} onRetry={refresh} />;
  return (
    <FlatList
      data={data.recipes}
      keyExtractor={(r) => r.id}
      renderItem={({ item }) => <RecipeRow recipe={item} detail={item.book.name} />}
      contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 24 }]}
      keyboardShouldPersistTaps="handled"
      ListEmptyComponent={
        settled ? (
          <Text style={[styles.empty, { color: c.muted }]}>No recipes match “{query}”.</Text>
        ) : undefined
      }
    />
  );
}

const styles = StyleSheet.create({
  search: {
    padding: 16,
    paddingTop: 4,
    gap: 12,
    width: "100%",
    maxWidth: 720,
    alignSelf: "center",
  },
  title: { fontFamily: serif, fontSize: 28, lineHeight: 34 },
  list: { paddingHorizontal: 16, gap: 14, width: "100%", maxWidth: 720, alignSelf: "center" },
  book: { borderWidth: 1, borderRadius: 16, overflow: "hidden" },
  cover: { height: 150 },
  empty: { fontSize: 16, textAlign: "center", padding: 24 },
});
