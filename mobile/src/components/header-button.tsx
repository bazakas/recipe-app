import { Pressable, Text } from "react-native";
import { useColors } from "~/theme";

export function HeaderButton({ title, onPress }: { title: string; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      hitSlop={10}
      style={{ paddingHorizontal: 8, paddingVertical: 6 }}
    >
      <Text style={{ color: c.accent, fontSize: 17 }}>{title}</Text>
    </Pressable>
  );
}
