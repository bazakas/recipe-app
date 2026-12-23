const KEY = "session";

/** Browsers have no keychain. The web version is only for previewing the app. */
export const tokenStore = {
  get: async () => window.localStorage.getItem(KEY),
  set: async (value: string) => window.localStorage.setItem(KEY, value),
  clear: async () => window.localStorage.removeItem(KEY),
};
