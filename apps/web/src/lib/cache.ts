/**
 * Remembers the last answer to each read, so a screen you've already seen appears at once and refreshes
 * behind your back. Any change you make forgets everything, so you never see figures from before it.
 * In the phone app the answers are also kept on disk, so opening the app doesn't wait for the database.
 */
const PREFIX = "ledgerly.cache.api."; // under the prefix that signing out clears
const MAX_SAVED = 200_000; // characters; localStorage is small

export function createCache(fetcher: (path: string) => Promise<unknown>, keepOnDisk: () => boolean) {
  const memory = new Map<string, { path: string; data: unknown }>();
  const pending = new Map<string, Promise<unknown>>();
  let version = 0;

  // "today" changes every morning; yesterday's answer is still the right thing to show for a moment.
  const keyOf = (path: string) => path.replace(/([?&]today=)[^&]*/, "$1");

  function peek<T>(path: string): T | null {
    const key = keyOf(path);
    const held = memory.get(key);
    if (held) return held.data as T;
    if (!keepOnDisk()) return null;
    try {
      return JSON.parse(localStorage.getItem(PREFIX + key) ?? "null") as T | null;
    } catch {
      return null;
    }
  }

  /** Reads fresh. Two screens asking for the same thing at the same moment share one request. */
  function read<T>(path: string): Promise<T> {
    const key = keyOf(path);
    const running = pending.get(key);
    if (running) return running as Promise<T>;
    const started = version;
    const request = fetcher(path)
      .then((data) => {
        if (started !== version) return data; // something changed while we were reading
        memory.set(key, { path, data });
        if (keepOnDisk()) {
          try {
            const text = JSON.stringify(data);
            if (text.length <= MAX_SAVED) localStorage.setItem(PREFIX + key, text);
          } catch {
            /* storage full: the app still works */
          }
        }
        return data;
      })
      .finally(() => {
        if (pending.get(key) === request) pending.delete(key);
      });
    pending.set(key, request);
    return request as Promise<T>;
  }

  function forget() {
    version++;
    memory.clear();
    pending.clear();
    try {
      Object.keys(localStorage).filter((k) => k.startsWith(PREFIX)).forEach((k) => localStorage.removeItem(k));
    } catch {
      /* storage unavailable */
    }
  }

  /** After a change: forget, then (in the phone app) quietly re-read what had been seen, ready for next time. */
  function changed() {
    const seen = [...memory.values()].map((v) => v.path);
    forget();
    if (!keepOnDisk()) return;
    const mine = version;
    // One at a time and after a pause, so whatever you tap next never waits behind more than one of these.
    setTimeout(async () => {
      for (const path of seen) {
        if (mine !== version) return;
        await read(path).catch(() => undefined);
      }
    }, 3000);
  }

  return { peek, read, forget, changed };
}
