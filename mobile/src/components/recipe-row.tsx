import { Link } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Cover } from "~/components/ui";
import { serif, useColors } from "~/theme";

export function RecipeRow({
  recipe,
  detail,
}: {
  recipe: { id: string; title: string; imageUrl: string | null };
  detail: string;
}) {
  const c = useColors();
  return (
    <Link href={{ pathname: "/recipes/[recipeId]", params: { recipeId: recipe.id } }} asChild>
      <Pressable
        accessibilityRole="link"
        style={StyleSheet.flatten([styles.row, { backgroundColor: c.surface, borderColor: c.line }])}
      >
        <Cover uri={recipe.imageUrl} name={recipe.title} style={styles.photo} />
        <View style={styles.text}>
          <Text numberOfLines={2} style={{ fontFamily: serif, fontSize: 18, color: c.ink }}>
            {recipe.title}
          </Text>
          <Text numberOfLines={1} style={{ fontSize: 13, color: c.muted }}>
            {detail}
          </Text>
        </View>
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", borderWidth: 1, borderRadius: 14, overflow: "hidden" },
  photo: { width: 92, minHeight: 84 },
  text: { flex: 1, padding: 12, gap: 4, justifyContent: "center" },
});
