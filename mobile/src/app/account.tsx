import { useRouter } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { AppAccount } from "@/lib/app-api-types";
import { isStoredPhoto } from "@/lib/photo-url";
import {
  Button,
  Cover,
  ErrorText,
  Field,
  Label,
  OfflineNote,
  Placeholder,
  Segments,
} from "~/components/ui";
import { errorMessage, request } from "~/lib/api";
import { pickPhoto, uploadPhoto, type PickedPhoto } from "~/lib/pick-photo";
import { useSession } from "~/lib/session";
import { chooseTheme, useThemeChoice, type ThemeChoice } from "~/lib/theme-choice";
import { useApi } from "~/lib/use-api";
import { serif, useColors } from "~/theme";

const THEMES: { value: ThemeChoice; label: string }[] = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "system", label: "System" },
];

/** The website's account settings, plus the way to custom weights and signing out. */
export default function Account() {
  const c = useColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { signOut } = useSession();
  const theme = useThemeChoice();
  const { data, error, offline, refresh } = useApi<AppAccount>("account");

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.page, { paddingBottom: insets.bottom + 32 }]}
      >
        <Text accessibilityRole="header" style={[styles.title, { color: c.ink }]}>
          Account settings
        </Text>
        {offline && error && <OfflineNote message={error} />}
        {data ? (
          <Profile account={data} onSaved={refresh} />
        ) : (
          <Placeholder error={error} onRetry={refresh} />
        )}

        <Section title="Appearance">
          <Segments label="Theme" options={THEMES} value={theme} onChange={chooseTheme} />
        </Section>

        <Section title="Custom weights">
          <Pressable
            accessibilityRole="link"
            onPress={() => router.push("/weights")}
            style={[styles.row, { backgroundColor: c.surface, borderColor: c.line }]}
          >
            <Text style={{ flex: 1, color: c.ink, fontSize: 16 }}>Your own grams per cup</Text>
            <Text style={{ color: c.muted, fontSize: 20 }}>›</Text>
          </Pressable>
        </Section>

        {data && <Password hasPassword={data.hasPassword} onSaved={refresh} />}

        <Button title="Sign out" kind="secondary" onPress={signOut} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const c = useColors();
  return (
    <View style={{ gap: 14 }}>
      <Text accessibilityRole="header" style={[styles.sectionTitle, { color: c.ink }]}>
        {title}
      </Text>
      {children}
    </View>
  );
}

function Saved({ children }: { children: string }) {
  const c = useColors();
  return (
    <Text accessibilityLiveRegion="polite" style={{ color: c.accent, fontSize: 14 }}>
      {children}
    </Text>
  );
}

function Profile({ account, onSaved }: { account: AppAccount; onSaved: () => Promise<void> }) {
  const c = useColors();
  const { session, updateUser } = useSession();
  // Null until they change it, so a fresh copy of the account still shows.
  const [newName, setNewName] = useState<string | null>(null);
  const [newImage, setNewImage] = useState<string | PickedPhoto | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const name = newName ?? account.name;
  const image = newImage ?? account.image;
  const preview = typeof image === "string" ? image.trim() : image.uri;
  // An uploaded photo's own address means nothing to people, so it isn't shown.
  const link = typeof image === "string" && !isStoredPhoto(image) ? image : "";

  function changeImage(next: string | PickedPhoto) {
    setNewImage(next);
    setSaved(false);
    setError(null);
  }

  async function choose() {
    try {
      const photo = await pickPhoto();
      if (photo) changeImage(photo);
    } catch {
      setError("That photo couldn't be opened. Try a different one.");
    }
  }

  async function save() {
    setPending(true);
    setError(null);
    setSaved(false);
    try {
      let url = image;
      if (typeof url !== "string") {
        url = await uploadPhoto(url, session?.token);
        setNewImage(url); // so saving again doesn't upload twice
      }
      const user = await request<{ name: string | null; image: string | null }>("account", {
        token: session?.token,
        body: { name, image: url },
      });
      await updateUser(user);
      await onSaved();
      setNewName(null);
      setNewImage(null);
      setSaved(true);
    } catch (err) {
      setError(errorMessage(err));
    }
    setPending(false);
  }

  return (
    <Section title="Profile">
      <View style={styles.person}>
        <Cover
          uri={/^(https?|file|data|blob):/i.test(preview) ? preview : null}
          name={name || account.email}
          style={[styles.picture, { borderColor: c.line }]}
        />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ color: c.muted, fontSize: 14 }}>Signed in as</Text>
          <Text style={{ color: c.ink, fontSize: 16 }}>{account.email}</Text>
        </View>
      </View>
      <Field
        label="Display name"
        value={name}
        onChangeText={(text) => {
          setNewName(text);
          setSaved(false);
        }}
        placeholder="Your name"
        autoComplete="name"
        editable={!pending}
      />
      <View style={{ gap: 8 }}>
        <Label>Profile picture</Label>
        {(account.canUpload || image) && (
          <View style={styles.buttons}>
            {account.canUpload && (
              <Button
                title={image ? "Change photo" : "Choose photo"}
                kind="secondary"
                disabled={pending}
                onPress={choose}
              />
            )}
            {image && (
              <Pressable
                accessibilityRole="button"
                disabled={pending}
                hitSlop={8}
                onPress={() => changeImage("")}
              >
                <Text style={{ color: c.hot, fontSize: 16 }}>Remove photo</Text>
              </Pressable>
            )}
          </View>
        )}
        <Field
          label={account.canUpload ? "Or an image link" : "Image link"}
          value={link}
          onChangeText={changeImage}
          placeholder="https://"
          autoCapitalize="none"
          autoCorrect={false}
          inputMode="url"
          editable={!pending}
        />
      </View>
      {error && <ErrorText>{error}</ErrorText>}
      {saved && <Saved>Profile saved.</Saved>}
      <Button title="Save profile" pending={pending} onPress={save} />
    </Section>
  );
}

function Password({ hasPassword, onSaved }: { hasPassword: boolean; onSaved: () => Promise<void> }) {
  const c = useColors();
  const { session } = useSession();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function save() {
    setSaved(false);
    if (next !== again) {
      setError("The new passwords don't match.");
      return;
    }
    setPending(true);
    setError(null);
    try {
      await request("account/password", {
        token: session?.token,
        body: { currentPassword: current, newPassword: next },
      });
      setCurrent("");
      setNext("");
      setAgain("");
      setSaved(true);
      await onSaved(); // they have a password now, if they didn't before
    } catch (err) {
      setError(errorMessage(err));
    }
    setPending(false);
  }

  return (
    <Section title={hasPassword ? "Change password" : "Set a password"}>
      {!hasPassword && (
        <Text style={{ color: c.muted, fontSize: 15, lineHeight: 21 }}>
          You currently sign in with Google. Set a password to also sign in with your email.
        </Text>
      )}
      {hasPassword && (
        <Field
          label="Current password"
          value={current}
          onChangeText={setCurrent}
          secureTextEntry
          autoComplete="current-password"
          textContentType="password"
        />
      )}
      <Field
        label="New password"
        value={next}
        onChangeText={setNext}
        placeholder="At least 8 characters"
        secureTextEntry
        autoComplete="new-password"
        textContentType="newPassword"
      />
      <Field
        label="Confirm new password"
        value={again}
        onChangeText={setAgain}
        secureTextEntry
        autoComplete="new-password"
        textContentType="newPassword"
      />
      {error && <ErrorText>{error}</ErrorText>}
      {saved && <Saved>Password updated.</Saved>}
      <Button
        title={hasPassword ? "Change password" : "Set password"}
        pending={pending}
        disabled={!next}
        onPress={save}
      />
    </Section>
  );
}

const styles = StyleSheet.create({
  page: {
    padding: 20,
    paddingTop: 4,
    gap: 32,
    width: "100%",
    maxWidth: 560,
    alignSelf: "center",
  },
  title: { fontFamily: serif, fontSize: 28, lineHeight: 34 },
  sectionTitle: { fontFamily: serif, fontSize: 21 },
  person: { flexDirection: "row", alignItems: "center", gap: 14 },
  picture: { width: 64, height: 64, borderRadius: 32, borderWidth: 1 },
  buttons: { flexDirection: "row", alignItems: "center", gap: 18 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 14,
  },
});
