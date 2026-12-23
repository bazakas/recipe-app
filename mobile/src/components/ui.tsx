import { Image, type ImageSource } from "expo-image";
import { useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type PressableProps,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from "react-native";
import { serif, useColors } from "~/theme";

export function Button({
  title,
  kind = "primary",
  icon,
  pending = false,
  disabled,
  ...props
}: Omit<PressableProps, "style" | "children"> & {
  title: string;
  kind?: "primary" | "secondary";
  icon?: ImageSource | number;
  pending?: boolean;
}) {
  const c = useColors();
  const primary = kind === "primary";
  const off = disabled || pending;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(off), busy: pending }}
      disabled={off}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: primary ? c.accent : c.surface,
          borderColor: primary ? c.accent : c.line,
          opacity: off ? 0.6 : pressed ? 0.8 : 1,
        },
      ]}
      {...props}
    >
      {pending ? (
        <ActivityIndicator color={primary ? c.accentFg : c.ink} />
      ) : (
        icon && <Image source={icon} style={styles.buttonIcon} accessible={false} />
      )}
      <Text style={[styles.buttonText, { color: primary ? c.accentFg : c.ink }]}>{title}</Text>
    </Pressable>
  );
}

export function Field({ label, style, ...props }: TextInputProps & { label: string }) {
  const c = useColors();
  return (
    <View style={{ gap: 6 }}>
      <Label>{label}</Label>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={c.muted}
        style={[
          styles.input,
          { color: c.ink, backgroundColor: c.surface, borderColor: c.line },
          style,
        ]}
        {...props}
      />
    </View>
  );
}

export function SearchField({ label, ...props }: TextInputProps & { label: string }) {
  const c = useColors();
  return (
    <TextInput
      accessibilityLabel={label}
      placeholder={label}
      placeholderTextColor={c.muted}
      autoCapitalize="none"
      autoCorrect={false}
      clearButtonMode="while-editing"
      returnKeyType="search"
      style={[styles.input, { color: c.ink, backgroundColor: c.surface, borderColor: c.line }]}
      {...props}
    />
  );
}

/** A row of choices where one is always picked. */
export function Segments<T extends string | number>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  const c = useColors();
  return (
    <View style={[styles.segments, { borderColor: c.line, backgroundColor: c.surface }]}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="button"
            accessibilityLabel={`${label} ${o.label}`}
            accessibilityState={{ selected: on }}
            onPress={() => onChange(o.value)}
            style={[styles.segment, on && { backgroundColor: c.accent }]}
          >
            <Text style={{ color: on ? c.accentFg : c.ink, fontSize: 15, fontWeight: "600" }}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Small capitals used for section headings. */
export function Label({ children }: { children: React.ReactNode }) {
  const c = useColors();
  return <Text style={[styles.label, { color: c.muted }]}>{children}</Text>;
}

/** A photo, or the first letter of the name when there isn't one. */
export function Cover({
  uri,
  name,
  style,
  letterSize = 30,
}: {
  uri: string | null;
  name: string;
  style: StyleProp<ViewStyle>;
  letterSize?: number;
}) {
  const c = useColors();
  const [failed, setFailed] = useState<string | null>(null);
  return (
    <View style={[styles.cover, { backgroundColor: c.accentSoft }, style]}>
      {uri && failed !== uri ? (
        <Image
          source={{ uri }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          transition={150}
          onError={() => setFailed(uri)}
          accessible={false}
        />
      ) : (
        <Text style={{ fontFamily: serif, fontSize: letterSize, color: c.accent }} accessible={false}>
          {name.trim().charAt(0).toUpperCase()}
        </Text>
      )}
    </View>
  );
}

export function ErrorText({ children }: { children: string }) {
  const c = useColors();
  return (
    <Text accessibilityRole="alert" style={{ color: c.hot, fontSize: 14 }}>
      {children}
    </Text>
  );
}

/** Shown above a page that couldn't be updated. */
export function OfflineNote({ message }: { message: string }) {
  const c = useColors();
  return (
    <View style={[styles.note, { backgroundColor: c.surface2, borderColor: c.line }]}>
      <Text style={{ color: c.muted, fontSize: 13 }}>{message} Showing the last saved copy.</Text>
    </View>
  );
}

/** Fills a screen that has nothing to show yet: loading, or what went wrong. */
export function Placeholder({ error, onRetry }: { error: string | null; onRetry: () => void }) {
  const c = useColors();
  return (
    <View style={styles.placeholder}>
      {error ? (
        <>
          <Text style={{ color: c.muted, fontSize: 16, textAlign: "center" }}>{error}</Text>
          <Button title="Try again" kind="secondary" onPress={onRetry} />
        </>
      ) : (
        <ActivityIndicator accessibilityLabel="Loading" color={c.muted} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 48,
    paddingHorizontal: 18,
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonIcon: { width: 18, height: 18 },
  buttonText: { fontSize: 16, fontWeight: "600" },
  input: { minHeight: 46, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, fontSize: 16 },
  label: { fontSize: 11, fontWeight: "700", letterSpacing: 1.3, textTransform: "uppercase" },
  segments: { flexDirection: "row", borderWidth: 1, borderRadius: 10, overflow: "hidden" },
  segment: { flex: 1, minHeight: 44, alignItems: "center", justifyContent: "center" },
  cover: { alignItems: "center", justifyContent: "center", overflow: "hidden" },
  note: { borderWidth: 1, borderRadius: 10, padding: 10 },
  placeholder: { flex: 1, alignItems: "center", justifyContent: "center", gap: 16, padding: 32 },
});
