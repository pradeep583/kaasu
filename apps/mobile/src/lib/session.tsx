import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { User } from "@fin/shared";
import { api, clearSession, normalizeServer, restore, saveSession, setUnauthorizedHandler } from "./api";

type Status = "loading" | "signedOut" | "signedIn";
interface SessionValue {
  status: Status;
  user: User | null;
  signIn: (server: string, email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const Ctx = createContext<SessionValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>("loading");
  const [user, setUser] = useState<User | null>(null);

  const signOut = useCallback(async () => {
    await clearSession();
    setUser(null);
    setStatus("signedOut");
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => void signOut()); // an expired token sends you back to sign in
    let cancelled = false;
    (async () => {
      const hasToken = await restore();
      if (!hasToken) return !cancelled && setStatus("signedOut");
      try {
        const me = await api<User>("/auth/me");
        if (!cancelled) {
          setUser(me);
          setStatus("signedIn");
        }
      } catch {
        // Only a rejected token should sign you out; a down server leaves the token in place.
        if (!cancelled) setStatus("signedOut");
      }
    })();
    return () => {
      cancelled = true;
      setUnauthorizedHandler(null);
    };
  }, [signOut]);

  const signIn = useCallback(async (server: string, email: string, password: string) => {
    const base = normalizeServer(server);
    const res = await api<User & { token?: string }>("/auth/login", { method: "POST", body: { email, password }, server: base });
    if (!res.token) throw new Error("The server did not return a sign-in token. Update the API and try again.");
    await saveSession(res.token, base);
    setUser({ id: res.id, email: res.email, name: res.name });
    setStatus("signedIn");
  }, []);

  const value = useMemo(() => ({ status, user, signIn, signOut }), [status, user, signIn, signOut]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSession(): SessionValue {
  const v = useContext(Ctx);
  if (!v) throw new Error("useSession must be used inside SessionProvider");
  return v;
}
