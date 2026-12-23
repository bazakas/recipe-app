import AsyncStorage from "@react-native-async-storage/async-storage";

/** The last copy of each page, so recipes you've opened still work offline. */

const PREFIX = "page:";

export async function readCache<T>(path: string): Promise<T | null> {
  try {
    const text = await AsyncStorage.getItem(PREFIX + path);
    return text ? (JSON.parse(text) as T) : null;
  } catch {
    return null;
  }
}

export function writeCache(path: string, data: unknown): Promise<void> {
  // Failing to save a copy (say, a full phone) shouldn't break the page.
  return AsyncStorage.setItem(PREFIX + path, JSON.stringify(data)).catch(() => {});
}

export function dropCache(path: string): Promise<void> {
  return AsyncStorage.removeItem(PREFIX + path).catch(() => {});
}

export async function clearCache(): Promise<void> {
  const keys = await AsyncStorage.getAllKeys();
  await AsyncStorage.multiRemove(keys.filter((k) => k.startsWith(PREFIX)));
}
