import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { clearCache } from "./useCachedApi";
import type { User } from "@fin/shared";
import { api, ApiError } from "./api";
import { isNativeApp } from "./native";
import { startTour } from "../features/tour/tourState";

// The phone app remembers who is signed in, so it can open on your last screen while the database starts.
// (The app lock, if on, still comes first.)
const REMEMBERED = "ledgerly.cache.user";
function rememberedUser(): User | null {
  if (!isNativeApp()) return null;
  try {
    return JSON.parse(localStorage.getItem(REMEMBERED) ?? "null");
  } catch {
    return null;
  }
}

interface AuthCtx {
  user: User | null;
  ready: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, name?: string) => Promise<void>;
  resetPassword: (email: string, code: string, newPassword: string) => Promise<void>;
  /** Same, with the 6-digit code that was emailed. */
  resetWithEmailCode: (email: string, code: string, newPassword: string) => Promise<void>;
  logout: () => Promise<void>;
}

const Ctx = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [saved] = useState(rememberedUser);
  const [user, setUser] = useState<User | null>(saved);
  const [ready, setReady] = useState(saved !== null);

  useEffect(() => {
    api<User>("/auth/me")
      .then(setUser)
      // A remembered person is only signed out if the session really has ended, not because of a hiccup.
      .catch((e) => (!saved || (e instanceof ApiError && e.status === 401)) && setUser(null))
      .finally(() => setReady(true));
  }, [saved]);

  useEffect(() => {
    if (!isNativeApp() || !ready) return;
    if (user) localStorage.setItem(REMEMBERED, JSON.stringify(user));
    else localStorage.removeItem(REMEMBERED);
  }, [user, ready]);

  const value: AuthCtx = {
    user,
    ready,
    login: async (email, password) => setUser(await api<User>("/auth/login", { method: "POST", body: { email, password } })),
    register: async (email, password, name) => {
      const created = await api<User>("/auth/register", { method: "POST", body: { email, password, name } });
      startTour();
      setUser(created);
    },
    resetPassword: async (email, code, newPassword) => setUser(await api<User>("/auth/reset", { method: "POST", body: { email, code, newPassword } })),
    resetWithEmailCode: async (email, code, newPassword) => setUser(await api<User>("/auth/otp/reset", { method: "POST", body: { email, code, newPassword } })),
    logout: async () => {
      await api("/auth/logout", { method: "POST" });
      clearCache();
      setUser(null);
    },
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error("useAuth outside AuthProvider");
  return c;
}
