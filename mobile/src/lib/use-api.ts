import { useCallback, useEffect, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import { ApiError, errorMessage, request } from "~/lib/api";
import { dropCache, readCache, writeCache } from "~/lib/cache";
import { useSession } from "~/lib/session";

type State<T> = { path: string; data: T | null; error: string | null; offline: boolean };

/**
 * Loads a page from the site when its screen opens, and again each time the
 * person comes back to it. The saved copy appears first, and stays if the site
 * can't be reached.
 */
export function useApi<T>(path: string) {
  const { session, signOut } = useSession();
  const token = session?.token;
  const [state, setState] = useState<State<T>>({ path, data: null, error: null, offline: false });
  const [refreshing, setRefreshing] = useState(false);
  const latest = useRef(0);
  const opening = useRef(false);
  const ignoreLoads = useCallback(() => {
    latest.current++;
  }, []);

  const load = useCallback(async () => {
    if (!token) return;
    const id = ++latest.current;
    const isLatest = () => latest.current === id;

    const saved = await readCache<T>(path);
    if (saved && isLatest()) {
      setState((s) =>
        s.path === path && s.data ? s : { path, data: saved, error: null, offline: false },
      );
    }
    try {
      const data = await request<T>(path, { token });
      if (!isLatest()) return;
      setState({ path, data, error: null, offline: false });
      // Searches aren't kept: there's no end of them.
      if (!path.includes("?")) await writeCache(path, data);
    } catch (err) {
      if (!isLatest()) return;
      const status = err instanceof ApiError ? err.status : 0;
      if (status === 401) return signOut();
      if (status === 404) {
        // Deleted, or no longer shared with this person.
        await dropCache(path);
        setState({ path, data: null, error: errorMessage(err), offline: false });
        return;
      }
      setState((s) => {
        const data = (s.path === path ? s.data : null) ?? saved;
        return { path, data, error: errorMessage(err), offline: data != null };
      });
    }
  }, [path, token, signOut]);

  // Don't rely on the focus event for the first load: right after signing in,
  // the first screen can open without getting one.
  useEffect(() => {
    opening.current = true;
    load().finally(() => {
      opening.current = false;
    });
    return ignoreLoads;
  }, [load, ignoreLoads]);

  useFocusEffect(
    useCallback(() => {
      if (!opening.current) load();
    }, [load]),
  );

  const refresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  // While a new search loads, keep showing the last results.
  return { ...state, settled: state.path === path, refreshing, refresh };
}
