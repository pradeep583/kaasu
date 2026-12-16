import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Fingerprint, Lock } from "lucide-react";
import { useAuth } from "../../lib/auth";
import { isNativeApp } from "../../lib/native";
import { askBiometric, checkPin, clearFailures, readLock, recordFailure, saveLock, shouldAutoLock } from "./lock";
import { PasswordInput } from "../../components/PasswordInput";

/** "Lock now" anywhere in the app. */
export const lockNow = () => window.dispatchEvent(new Event("ledgerly:lock"));

/** Shows the lock screen instead of the app, so nothing sits underneath it. */
export function LockGate({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const userId = user!.id;
  // Locked on every fresh load when a lock is set.
  const [locked, setLocked] = useState(() => readLock(userId) !== null);
  const lastActive = useRef(Date.now());

  useEffect(() => {
    const lock = () => readLock(userId) && setLocked(true);
    const check = () => {
      const c = readLock(userId);
      if (c && shouldAutoLock(lastActive.current, Date.now(), c.idleMinutes)) setLocked(true);
    };
    const touch = () => {
      check(); // a sleeping laptop fires no timers, so check before counting this as activity
      lastActive.current = Date.now();
    };
    const timer = window.setInterval(check, 15_000);
    window.addEventListener("pointerdown", touch, true);
    window.addEventListener("keydown", touch, true);
    window.addEventListener("ledgerly:lock", lock);
    document.addEventListener("visibilitychange", check);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("pointerdown", touch, true);
      window.removeEventListener("keydown", touch, true);
      window.removeEventListener("ledgerly:lock", lock);
      document.removeEventListener("visibilitychange", check);
    };
  }, [userId]);

  const unlock = useCallback(() => {
    lastActive.current = Date.now();
    clearFailures(userId);
    setLocked(false);
  }, [userId]);

  return locked ? <LockScreen onUnlock={unlock} /> : <>{children}</>;
}

function LockScreen({ onUnlock }: { onUnlock: () => void }) {
  const { user, logout } = useAuth();
  const userId = user!.id;
  const config = readLock(userId);
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  /** Removing the lock is safe here because getting back in then needs the account password. */
  async function signOut() {
    saveLock(userId, null);
    await logout();
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!config || !pin) return;
    setBusy(true);
    const ok = await checkPin(pin, config);
    setBusy(false);
    if (ok) return onUnlock();
    setPin("");
    const left = recordFailure(userId);
    if (left === 0) return void signOut();
    setError(`Wrong PIN. ${left} ${left === 1 ? "try" : "tries"} left before you're signed out.`);
  }

  async function biometric() {
    if (config?.credentialId && (await askBiometric(config.credentialId))) onUnlock();
    else setError("That didn't work. Enter your PIN instead.");
  }

  // In the phone app, ask for the fingerprint straight away, once the screen is actually showing.
  const asked = useRef(false);
  const credentialId = config?.credentialId;
  useEffect(() => {
    if (!credentialId || !isNativeApp()) return;
    const ask = () => {
      if (asked.current || document.visibilityState !== "visible") return;
      asked.current = true;
      void askBiometric(credentialId).then((ok) => ok && onUnlock()); // cancelling just leaves the PIN box
    };
    ask();
    document.addEventListener("visibilitychange", ask);
    return () => document.removeEventListener("visibilitychange", ask);
  }, [credentialId, onUnlock]);

  return (
    <main className="lock-screen">
      <form className="card lock-card" onSubmit={submit}>
        <Lock size={28} aria-hidden />
        <h1>Kaasu is locked</h1>
        <label>PIN
          <PasswordInput inputMode="numeric" autoComplete="off" autoFocus={!(config?.credentialId && isNativeApp())} maxLength={8} value={pin} onChange={(e) => { setPin(e.target.value.replace(/\D/g, "")); setError(null); }} />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="primary" disabled={busy || pin.length < 4}>Unlock</button>
        {config?.credentialId && <button type="button" onClick={() => void biometric()}><Fingerprint size={17} aria-hidden />Use fingerprint or face</button>}
        <button type="button" className="link" onClick={() => void signOut()}>Forgot PIN? Sign out</button>
      </form>
    </main>
  );
}
