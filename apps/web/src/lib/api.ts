import { useCallback, useEffect, useState } from "react";
import { fetchWithRetry } from "./retry";
import { createCache } from "./cache";
import { isNativeApp } from "./native";

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/** The phone app answers requests itself instead of calling a server (see src/device). */
let transport: typeof fetch | undefined;
export const setTransport = (t: typeof fetch) => {
  transport = t;
};

export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const method = init.method ?? "GET";
  // Anything that isn't a plain read may change the figures. The repeating-payments check runs on every
  // visit and changes nothing most days, so the screen that calls it reloads for itself.
  const writes = method !== "GET" && !path.startsWith("/recurring/run");
  if (writes && path.startsWith("/auth/")) cache.forget();
  const res = await fetchWithRetry(`/api${path}`, {
    method,
    credentials: "include",
    headers: init.body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
  }, transport ? { fetcher: transport, retries: 0, timeoutMs: 60_000 } : undefined);
  const data = await res.json().catch(() => ({}));
  if (writes && !path.startsWith("/auth/")) cache.changed();
  if (res.status === 401) cache.forget();
  if (!res.ok) throw new ApiError(res.status, (data as { error?: string }).error ?? `Request failed (${res.status})`);
  // Something was saved or removed: budget alerts and reminders look again.
  if (writes && !path.startsWith("/auth/login")) globalThis.dispatchEvent?.(new Event("ledgerly:changed"));
  return data as T;
}

export const cache = createCache((path) => api(path), isNativeApp);

/**
 * Load data on mount and whenever the path changes; `reload` refetches. Something seen before is shown
 * straight away and updated when the fresh answer arrives, so `loading` means "nothing to show yet".
 */
export function useApi<T>(path: string | null) {
  const [held, setHeld] = useState(() => ({ path, data: path ? cache.peek<T>(path) : null }));
  const [error, setError] = useState<string | null>(null);
  const [fetching, setFetching] = useState(Boolean(path));

  // Switching to another path: use what we remember for it; failing that keep the old figures until it loads.
  const remembered = path && held.path !== path ? cache.peek<T>(path) : null;
  const data = remembered ?? held.data;
  const loading = fetching && !remembered && (held.path !== path || held.data === null);

  const load = useCallback(() => {
    if (!path) return Promise.resolve();
    const saved = cache.peek<T>(path);
    if (saved !== null) setHeld({ path, data: saved });
    setFetching(true);
    return cache
      .read<T>(path)
      .then((d) => {
        setHeld({ path, data: d });
        setError(null);
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setFetching(false));
  }, [path]);

  useEffect(() => {
    void load();
  }, [load]);

  return { data, error, loading, reload: load };
}

export const currentMonth = () => new Date().toISOString().slice(0, 7);
