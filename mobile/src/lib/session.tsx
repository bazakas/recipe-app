import { createContext, use, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { AppSession, AppUser } from "@/lib/app-api-types";
import { ApiError, request } from "~/lib/api";
import { clearCache } from "~/lib/cache";
import { tokenStore } from "~/lib/token-store";

type SessionContext = {
  /** Undefined until the saved session has been read. */
  session: AppSession | null | undefined;
  signIn: (session: AppSession) => Promise<void>;
  signOut: () => Promise<void>;
  /** Show changes to their profile without waiting for the next launch. */
  updateUser: (changes: Partial<AppUser>) => Promise<void>;
};

const Context = createContext<SessionContext | null>(null);

export function useSession(): SessionContext {
  const value = use(Context);
  if (!value) throw new Error("useSession needs a SessionProvider");
  return value;
}

async function readSaved(): Promise<AppSession | null> {
  try {
    const text = await tokenStore.get();
    return text ? (JSON.parse(text) as AppSession) : null;
  } catch {
    return null; // unreadable, so ask them to sign in again
  }
}

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<AppSession | null | undefined>(undefined);

  const changes = useRef(0); // counts sign-ins and sign-outs

  const signIn = useCallback(async (next: AppSession) => {
    changes.current++;
    await tokenStore.set(JSON.stringify(next));
    setSession(next);
  }, []);

  const signOut = useCallback(async () => {
    changes.current++;
    setSession(null);
    await Promise.all([tokenStore.clear(), clearCache()]);
  }, []);

  const updateUser = useCallback(
    async (changes: Partial<AppUser>) => {
      if (session) await signIn({ ...session, user: { ...session.user, ...changes } });
    },
    [session, signIn],
  );

  useEffect(() => {
    let mounted = true;
    // False once this is out of date, e.g. they signed out while it was loading.
    const isCurrent = () => mounted && changes.current === 0;
    (async () => {
      const saved = await readSaved();
      if (!isCurrent()) return;
      setSession(saved);
      if (!saved) return;
      try {
        // Each launch renews the session, so it only ends after months unused.
        const renewed = await request<AppSession>("session", { token: saved.token });
        if (isCurrent()) await signIn(renewed);
      } catch (err) {
        if (isCurrent() && err instanceof ApiError && err.status === 401) await signOut();
      }
    })();
    return () => {
      mounted = false;
    };
  }, [signIn, signOut]);

  const value = useMemo(
    () => ({ session, signIn, signOut, updateUser }),
    [session, signIn, signOut, updateUser],
  );
  return <Context value={value}>{children}</Context>;
}
