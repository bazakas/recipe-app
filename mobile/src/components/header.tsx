import { useRouter } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Cover } from "~/components/ui";
import { useGoHome } from "~/lib/go-home";
import { useSession } from "~/lib/session";
import { serif, useColors } from "~/theme";

/**
 * Options for the bar at the top of each screen. On iPhones the content goes in
 * as "items", which can turn off the glass bubble iOS 26 draws around each one;
 * the plain version is for the web preview.
 */
export const homeLink = {
  headerBackVisible: true, // beside the link, not replaced by it
  headerLeft: () => <HomeLink />,
  unstable_headerLeftItems: () => [customItem(<HomeLink />)],
};

export function headerRight(content: React.ReactNode) {
  const element = <View style={styles.right}>{content}</View>;
  return {
    headerRight: () => (content ? element : null),
    unstable_headerRightItems: () => (content ? [customItem(element)] : []),
  };
}

function customItem(element: React.ReactElement) {
  return { type: "custom" as const, element, hidesSharedBackground: true };
}

/** The app's name, which goes back to the list of books, as on the website. */
function HomeLink() {
  const c = useColors();
  const goHome = useGoHome();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel="Recipe Box, home"
      onPress={goHome}
      hitSlop={10}
      style={styles.home}
    >
      <Text numberOfLines={1} style={{ fontFamily: serif, fontSize: 19, fontWeight: "600", color: c.ink }}>
        Recipe Box
      </Text>
    </Pressable>
  );
}

/** The person's picture, or their initial, which opens their settings. */
export function AccountButton() {
  const c = useColors();
  const router = useRouter();
  const { session } = useSession();
  if (!session) return null;
  const { name, email, image } = session.user;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Account settings"
      onPress={() => router.push("/account")}
      hitSlop={8}
    >
      <Cover
        uri={image ?? null}
        name={name || email}
        letterSize={16}
        style={[styles.avatar, { borderColor: c.line }]}
      />
    </Pressable>
  );
}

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

const styles = StyleSheet.create({
  home: { paddingHorizontal: 4, paddingVertical: 6 },
  right: { flexDirection: "row", alignItems: "center", gap: 8 },
  avatar: { width: 34, height: 34, borderRadius: 17, borderWidth: 1 },
});
