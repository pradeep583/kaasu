/**
 * App lock: a screen lock for this device, so someone who picks up your unlocked phone or laptop can't browse your money.
 * It is not encryption. Your account password and session are what protect the data on the server.
 */
import { nativePlugins } from "../../lib/native";

export interface LockConfig {
  salt: string;
  hash: string;
  /** Lock again after this many minutes without activity. */
  idleMinutes: number;
  /** Set when fingerprint or face unlock is switched on. */
  credentialId?: string;
}

export const MAX_ATTEMPTS = 5;
const keyFor = (userId: string) => `ledgerly.lock.${userId}`;
const attemptsKey = (userId: string) => `ledgerly.lock-fails.${userId}`;

const toB64 = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b)));
const fromB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export const validPin = (pin: string) => /^\d{4,8}$/.test(pin);

export async function hashPin(pin: string, salt: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]);
  return toB64(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: fromB64(salt), iterations: 150_000 }, key, 256));
}

export async function createLock(pin: string, idleMinutes: number): Promise<LockConfig> {
  const salt = toB64(crypto.getRandomValues(new Uint8Array(16)));
  return { salt, hash: await hashPin(pin, salt), idleMinutes };
}

export const checkPin = async (pin: string, c: LockConfig) => (await hashPin(pin, c.salt)) === c.hash;

export const shouldAutoLock = (lastActiveMs: number, nowMs: number, idleMinutes: number) => nowMs - lastActiveMs >= idleMinutes * 60_000;

export function readLock(userId: string): LockConfig | null {
  try {
    const c = JSON.parse(localStorage.getItem(keyFor(userId)) ?? "null");
    return c && typeof c.hash === "string" && typeof c.salt === "string" ? c : null;
  } catch {
    return null;
  }
}
export function saveLock(userId: string, config: LockConfig | null) {
  if (config) localStorage.setItem(keyFor(userId), JSON.stringify(config));
  else localStorage.removeItem(keyFor(userId));
  localStorage.removeItem(attemptsKey(userId));
}
/** Counted in storage, so reloading the page doesn't reset it. Returns tries left. */
export function recordFailure(userId: string): number {
  const n = Number(localStorage.getItem(attemptsKey(userId)) ?? 0) + 1;
  localStorage.setItem(attemptsKey(userId), String(n));
  return Math.max(0, MAX_ATTEMPTS - n);
}
export const clearFailures = (userId: string) => localStorage.removeItem(attemptsKey(userId));

// ---------- Fingerprint / face: Android's own prompt in the app, the browser's (WebAuthn) on the web ----------

/** What is stored in place of a WebAuthn id when the installed app does the checking. */
const NATIVE = "android";

const phone = () => nativePlugins()?.NativeBiometric;

async function askPhone(): Promise<boolean> {
  try {
    await phone()!.verifyIdentity({ title: "Unlock Kaasu", subtitle: "Use your fingerprint or face", negativeButtonText: "Use PIN", maxAttempts: 3 });
    return true;
  } catch {
    return false;
  }
}

export async function biometricAvailable(): Promise<boolean> {
  try {
    if (phone()) return (await phone()!.isAvailable({ useFallback: false })).isAvailable;
    return Boolean(window.PublicKeyCredential) && (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable());
  } catch {
    return false;
  }
}

const challenge = () => crypto.getRandomValues(new Uint8Array(32));

export async function enrolBiometric(userId: string, email: string): Promise<string> {
  if (phone()) {
    if (!(await askPhone())) throw new Error("Nothing was set up");
    return NATIVE;
  }
  const cred = (await navigator.credentials.create({
    publicKey: {
      challenge: challenge(),
      rp: { name: "Kaasu" },
      user: { id: new TextEncoder().encode(userId.slice(0, 64)), name: email, displayName: email },
      pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required" },
      timeout: 60_000,
    },
  })) as PublicKeyCredential | null;
  if (!cred) throw new Error("Nothing was set up");
  return toB64(cred.rawId);
}

/** Resolves true only if the device verified the person. */
export async function askBiometric(credentialId: string): Promise<boolean> {
  if (phone()) return askPhone();
  try {
    const got = await navigator.credentials.get({
      publicKey: { challenge: challenge(), allowCredentials: [{ type: "public-key", id: fromB64(credentialId) }], userVerification: "required", timeout: 60_000 },
    });
    return Boolean(got);
  } catch {
    return false;
  }
}
