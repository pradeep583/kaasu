import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";

const TOKEN_KEY = "ledgerly.token";
const BASE_KEY = "ledgerly.server";
const isWeb = Platform.OS === "web";

/** The Android emulator reaches the computer's localhost at 10.0.2.2. A real phone needs the computer's LAN address. */
export const DEFAULT_SERVER = Platform.OS === "android" ? "http://10.0.2.2:4000" : "http://localhost:4000";

async function read(key: string): Promise<string | null> {
  return isWeb ? (globalThis.localStorage?.getItem(key) ?? null) : SecureStore.getItemAsync(key);
}
async function write(key: string, value: string): Promise<void> {
  if (isWeb) globalThis.localStorage?.setItem(key, value);
  else await SecureStore.setItemAsync(key, value);
}
async function remove(key: string): Promise<void> {
  if (isWeb) globalThis.localStorage?.removeItem(key);
  else await SecureStore.deleteItemAsync(key);
}

let token: string | null = null;
let server = DEFAULT_SERVER;
let onUnauthorized: (() => void) | null = null;

export const getServer = () => server;
export const setUnauthorizedHandler = (fn: (() => void) | null) => {
  onUnauthorized = fn;
};

/** Load the saved server address and sign-in token. Returns true when a token was found. */
export async function restore(): Promise<boolean> {
  const [t, s] = await Promise.all([read(TOKEN_KEY), read(BASE_KEY)]);
  token = t;
  if (s) server = s;
  return Boolean(t);
}

export async function saveSession(newToken: string, newServer: string) {
  token = newToken;
  server = newServer;
  await Promise.all([write(TOKEN_KEY, newToken), write(BASE_KEY, newServer)]);
}

export async function clearSession() {
  token = null;
  await remove(TOKEN_KEY);
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export function normalizeServer(input: string): string {
  const trimmed = input.trim().replace(/\/+$/, "").replace(/\/api$/, "");
  return /^https?:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`;
}

export async function api<T = unknown>(path: string, opts: { method?: string; body?: unknown; server?: string } = {}): Promise<T> {
  const base = opts.server ?? server;
  let res: Response;
  try {
    res = await fetch(`${base}/api${path}`, {
      method: opts.method ?? "GET",
      headers: {
        "Content-Type": "application/json",
        "X-Client": "mobile", // asks the API to return a token instead of relying on cookies
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    });
  } catch {
    throw new ApiError(0, `Can't reach ${base}. Check the server address and that the API is running.`);
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && token) onUnauthorized?.();
    throw new ApiError(res.status, (data as { error?: string }).error ?? `Request failed (${res.status})`);
  }
  return data as T;
}
