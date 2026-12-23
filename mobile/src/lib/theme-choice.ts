import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSyncExternalStore } from "react";
import { Appearance, Platform } from "react-native";

/** Light, dark, or whatever the phone is set to. Kept on this phone only. */
export type ThemeChoice = "light" | "dark" | "system";

const KEY = "theme";
let choice: ThemeChoice = "system";
const listeners = new Set<() => void>();

function apply(next: ThemeChoice) {
  choice = next;
  // Also covers what iOS draws, such as the keyboard. Browsers can't do this.
  if (Platform.OS !== "web") Appearance.setColorScheme(next === "system" ? "auto" : next);
  listeners.forEach((notify) => notify());
}

export async function loadThemeChoice(): Promise<void> {
  const saved = await AsyncStorage.getItem(KEY).catch(() => null);
  if (saved === "light" || saved === "dark") apply(saved);
}

export function chooseTheme(next: ThemeChoice): void {
  apply(next);
  AsyncStorage.setItem(KEY, next).catch(() => {}); // it still applies until the app closes
}

function subscribe(notify: () => void) {
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
  };
}

export function useThemeChoice(): ThemeChoice {
  return useSyncExternalStore(subscribe, () => choice);
}
