import * as WebBrowser from "expo-web-browser";
import { StyleSheet, Text, View } from "react-native";
import { Button, Label } from "~/components/ui";
import { SITE_URL } from "~/lib/api";
import { useSession } from "~/lib/session";
import { useColors } from "~/theme";

export default function Account() {
  const c = useColors();
  const { session, signOut } = useSession();
  return (
    <View style={styles.page}>
      <View style={{ gap: 4 }}>
        <Label>Signed in as</Label>
        {session?.user.name && (
          <Text style={{ color: c.ink, fontSize: 18 }}>{session.user.name}</Text>
        )}
        <Text style={{ color: c.muted, fontSize: 16 }}>{session?.user.email}</Text>
      </View>
      <Button
        title="Manage account on the website"
        kind="secondary"
        onPress={() => WebBrowser.openBrowserAsync(`${SITE_URL}/settings/account`)}
      />
      <Button title="Sign out" onPress={signOut} />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { padding: 24, gap: 16, width: "100%", maxWidth: 520, alignSelf: "center" },
});
