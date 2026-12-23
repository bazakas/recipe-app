import * as SecureStore from "expo-secure-store";

const KEY = "session";

/** Keeps the sign-in token in the phone's keychain. */
export const tokenStore = {
  get: () => SecureStore.getItemAsync(KEY),
  set: (value: string) => SecureStore.setItemAsync(KEY, value),
  clear: () => SecureStore.deleteItemAsync(KEY),
};
