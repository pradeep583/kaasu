import { useEffect, useState } from "react";
import { useApi } from "./api";
import { useAuth } from "./auth";

const PREFIX = "ledgerly.cache.";

/** Forget saved copies, for example on sign out. */
export function clearCache() {
  try {
    Object.keys(localStorage).filter((k) => k.startsWith(PREFIX)).forEach((k) => localStorage.removeItem(k));
  } catch {
    /* storage unavailable */
  }
}

/**
 * Like useApi, but keeps the last good answer on this device. If the server can't be reached,
 * you see that copy (with `savedAt` set so the screen can say so) instead of an error.
 */
export function useCachedApi<T>(path: string, name: string) {
  const { user } = useAuth();
  const key = `${PREFIX}${user?.id}.${name}`;
  const live = useApi<T>(path);
  const [fresh, setFresh] = useState<string | null>(null);

  useEffect(() => {
    if (!live.data || live.error) return;
    try {
      localStorage.setItem(key, JSON.stringify({ at: new Date().toISOString(), data: live.data }));
    } catch {
      /* storage full or unavailable: the app still works online */
    }
    setFresh(key);
  }, [live.data, live.error, key]);

  let saved: { at: string; data: T } | null = null;
  if (live.error && fresh !== key) {
    try {
      saved = JSON.parse(localStorage.getItem(key) ?? "null");
    } catch {
      saved = null;
    }
  }
  const data = live.error ? saved?.data ?? live.data : live.data;
  return { ...live, data, savedAt: live.error && saved ? saved.at : null };
}
