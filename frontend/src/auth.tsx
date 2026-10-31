import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import { createContext, PropsWithChildren, useCallback, useContext, useEffect, useState } from "react";
import { Platform } from "react-native";

import { api, setToken, setUnauthorizedHandler, TOKEN_KEY } from "@/src/api";
import { queryClient } from "@/src/query-client";
import { storage } from "@/src/utils/storage";

WebBrowser.maybeCompleteAuthSession();

export type User = {
  user_id: string;
  email: string;
  name?: string;
  picture?: string | null;
  auth_provider: "password" | "google";
  is_demo_account?: boolean;
};

type AuthCtx = {
  user: User | null | undefined; // undefined = loading
  signInEmail: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  signInGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  clearLocal: () => Promise<void>;
};

const Ctx = createContext<AuthCtx | null>(null);

// Captured at module load, before the router can rewrite the URL.
const initialWebUrl = Platform.OS === "web" && typeof window !== "undefined" ? window.location.href : null;
const extractSessionId = (url?: string | null) => url?.match(/[?#&]session_id=([^&#]+)/)?.[1] ?? null;
const usedSessionIds = new Set<string>();

function cleanWebUrl() {
  const u = new URL(window.location.href);
  u.searchParams.delete("session_id");
  const hp = new URLSearchParams(u.hash.replace(/^#/, ""));
  hp.delete("session_id");
  u.hash = hp.toString() ? `#${hp.toString()}` : "";
  window.history.replaceState(window.history.state, "", u.toString());
}

export function AuthProvider({ children }: PropsWithChildren) {
  const [user, setUser] = useState<User | null | undefined>(undefined);

  const persist = useCallback(async (t: string, u: User) => {
    setToken(t);
    await storage.secureSet(TOKEN_KEY, t);
    setUser(u);
  }, []);

  const clearLocal = useCallback(async () => {
    setToken(null);
    await storage.secureRemove(TOKEN_KEY);
    queryClient.clear();
    setUser(null);
  }, []);

  const exchange = useCallback(
    async (sid: string) => {
      if (usedSessionIds.has(sid)) return;
      usedSessionIds.add(sid);
      const r = await api<{ session_token: string; user: User }>("/auth/session", {
        method: "POST",
        body: { session_id: sid },
      });
      await persist(r.session_token, r.user);
    },
    [persist],
  );

  useEffect(() => {
    setUnauthorizedHandler(() => {
      clearLocal();
    });
    let sub: { remove: () => void } | undefined;
    (async () => {
      try {
        if (Platform.OS === "web") {
          const sid = extractSessionId(initialWebUrl);
          if (sid) {
            await exchange(sid);
            cleanWebUrl();
            return;
          }
        } else {
          const sid = extractSessionId(await Linking.getInitialURL());
          if (sid) {
            await exchange(sid);
            return;
          }
        }
      } catch {
        // fall through to stored session
      }
      const t = await storage.secureGet<string | null>(TOKEN_KEY, null);
      if (!t) return setUser(null);
      setToken(t);
      try {
        setUser(await api<User>("/auth/me"));
      } catch (e: any) {
        if (e?.status === 401) await clearLocal();
        else setUser(null);
      }
    })();
    if (Platform.OS !== "web") {
      sub = Linking.addEventListener("url", ({ url }) => {
        const sid = extractSessionId(url);
        if (sid) exchange(sid).catch(() => {});
      });
    }
    return () => sub?.remove();
  }, [exchange, clearLocal]);

  const signInEmail = useCallback(
    async (email: string, password: string) => {
      const r = await api("/auth/login", { method: "POST", body: { email, password } });
      await persist(r.session_token, r.user);
    },
    [persist],
  );

  const register = useCallback(
    async (name: string, email: string, password: string) => {
      const r = await api("/auth/register", { method: "POST", body: { name, email, password } });
      await persist(r.session_token, r.user);
    },
    [persist],
  );

  const signInGoogle = useCallback(async () => {
    if (Platform.OS === "web") {
      const redirect = window.location.origin + "/";
      window.location.href = `https://auth.emergentagent.com/?redirect=${encodeURIComponent(redirect)}`;
      return;
    }
    const redirect = Linking.createURL("");
    let captured: string | null = null;
    const s = Linking.addEventListener("url", ({ url }) => {
      captured = url;
    });
    try {
      const result = await WebBrowser.openAuthSessionAsync(
        `https://auth.emergentagent.com/?redirect=${encodeURIComponent(redirect)}`,
        redirect,
      );
      const url = (result.type === "success" ? result.url : null) ?? captured ?? (await Linking.getInitialURL());
      const sid = extractSessionId(url);
      if (sid) await exchange(sid);
    } finally {
      s.remove();
    }
  }, [exchange]);

  const signOut = useCallback(async () => {
    try {
      await api("/auth/logout", { method: "POST" });
    } catch {
      // local sign-out still proceeds
    }
    await clearLocal();
  }, [clearLocal]);

  return (
    <Ctx.Provider value={{ user, signInEmail, register, signInGoogle, signOut, clearLocal }}>{children}</Ctx.Provider>
  );
}

export function useAuth() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useAuth outside AuthProvider");
  return c;
}
