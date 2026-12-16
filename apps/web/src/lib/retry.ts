/**
 * Retries for requests that are safe to repeat. Only reads (GET) are retried: repeating a save could
 * create the same thing twice.
 */
export interface RetryOptions {
  retries?: number;
  timeoutMs?: number;
  fetcher?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
}

/** The server or a proxy in front of it is briefly unavailable, or asks us to slow down. */
const TRANSIENT = new Set([429, 502, 503, 504]);
/** Don't keep someone staring at a spinner: a longer wait than this is reported instead. */
const MAX_WAIT_MS = 5_000;

export async function fetchWithRetry(url: string, init: RequestInit = {}, opts: RetryOptions = {}): Promise<Response> {
  const { retries = 2, timeoutMs = 20_000, fetcher = fetch, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) } = opts;
  const attempts = (init.method ?? "GET").toUpperCase() === "GET" ? retries + 1 : 1;

  for (let attempt = 1; ; attempt++) {
    const last = attempt >= attempts;
    let wait = 400 * 2 ** (attempt - 1);
    const abort = new AbortController();
    // Saves get longer, because restoring a big backup takes a while.
    const timer = setTimeout(() => abort.abort(), attempts > 1 ? timeoutMs : timeoutMs * 4);
    try {
      const res = await fetcher(url, { ...init, signal: abort.signal });
      if (last || !TRANSIENT.has(res.status)) return res;
      const asked = Number(res.headers.get("retry-after")) * 1000;
      if (asked > MAX_WAIT_MS) return res;
      if (asked > 0) wait = asked;
    } catch (e) {
      if (last) throw new Error(abort.signal.aborted ? "The server took too long to answer." : "Can't reach the server. Check your connection.", { cause: e });
    } finally {
      clearTimeout(timer);
    }
    await sleep(wait);
  }
}
