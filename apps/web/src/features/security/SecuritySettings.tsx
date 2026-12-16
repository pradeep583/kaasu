import { Select } from "../../components/Select";
import { useEffect, useState, type FormEvent } from "react";
import { useAuth } from "../../lib/auth";
import { usePrivacy } from "../../lib/privacy";
import { isNativeApp } from "../../lib/native";
import { biometricAvailable, createLock, enrolBiometric, readLock, saveLock, validPin, checkPin, type LockConfig } from "./lock";
import { lockNow } from "./LockGate";
import { PasswordInput } from "../../components/PasswordInput";

const IDLE = [1, 5, 15, 60];

export function SecuritySettings() {
  const { user } = useAuth();
  const userId = user!.id;
  const privacy = usePrivacy();
  const [config, setConfig] = useState<LockConfig | null>(() => readLock(userId));
  const [pin, setPin] = useState("");
  const [again, setAgain] = useState("");
  const [current, setCurrent] = useState("");
  const [idle, setIdle] = useState(5);
  const [canBio, setCanBio] = useState<boolean | null>(null); // null while we ask the device
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void biometricAvailable().then(setCanBio);
  }, []);

  function save(next: LockConfig | null) {
    saveLock(userId, next);
    setConfig(next);
    setError(null);
  }

  async function turnOn(e: FormEvent) {
    e.preventDefault();
    // Browsers only allow the PIN to be scrambled on https:// or localhost.
    if (!window.isSecureContext) return setError("App lock needs a secure (https) address. It won't work over plain Wi-Fi testing.");
    if (!validPin(pin)) return setError("Use 4 to 8 digits.");
    if (pin !== again) return setError("The two PINs don't match.");
    save(await createLock(pin, idle));
    setPin("");
    setAgain("");
  }

  async function turnOff(e: FormEvent) {
    e.preventDefault();
    if (!config || !(await checkPin(current, config))) return setError("That isn't your current PIN.");
    save(null);
    setCurrent("");
  }

  async function toggleBiometric() {
    if (!config) return;
    if (config.credentialId) return save({ ...config, credentialId: undefined });
    try {
      save({ ...config, credentialId: await enrolBiometric(userId, user!.email) });
    } catch {
      setError("Fingerprint or face unlock wasn't set up.");
    }
  }

  return (
    <section className="card stack">
      <h2>Privacy and lock</h2>
      <label className="check-row">
        <input type="checkbox" checked={privacy.hidden} onChange={privacy.toggle} />
        <span>Hide amounts<br /><span className="muted small">Shows ₹•••• everywhere. The eye button at the top does the same.</span></span>
      </label>

      {canBio !== null && (canBio || config?.credentialId ? (
        <label className="check-row">
          <input type="checkbox" role="switch" checked={Boolean(config?.credentialId)} disabled={!config} onChange={() => void toggleBiometric()} />
          <span>Fingerprint unlock<br /><span className="muted small">{config ? "Your PIN still works if the fingerprint doesn't." : "Turn on app lock below first. Its PIN is the fallback."}</span></span>
        </label>
      ) : (
        <p className="muted small">{isNativeApp() ? "For fingerprint unlock, add a fingerprint in your phone's Settings first." : "This device or browser doesn't support fingerprint unlock."}</p>
      ))}

      <h3>App lock</h3>
      <p className="muted">Ask for a PIN when Kaasu opens or has been left alone. It locks the screen on this device only.</p>
      {config ? (
        <>
          <p className="pos" role="status">App lock is on.</p>
          <div className="row">
            <label>Lock after
              <Select value={config.idleMinutes} onChange={(e) => save({ ...config, idleMinutes: Number(e.target.value) })}>
                {IDLE.map((m) => <option key={m} value={m}>{m} {m === 1 ? "minute" : "minutes"} idle</option>)}
              </Select>
            </label>
            <button onClick={lockNow}>Lock now</button>
          </div>
          <form className="row" onSubmit={turnOff}>
            <PasswordInput inputMode="numeric" autoComplete="off" maxLength={8} placeholder="Current PIN" aria-label="Current PIN" value={current} onChange={(e) => { setCurrent(e.target.value); setError(null); }} />
            <button>Turn off lock</button>
          </form>
        </>
      ) : (
        <form className="row" onSubmit={turnOn}>
          <PasswordInput inputMode="numeric" autoComplete="off" maxLength={8} placeholder="New PIN" aria-label="New PIN" value={pin} onChange={(e) => { setPin(e.target.value); setError(null); }} />
          <PasswordInput inputMode="numeric" autoComplete="off" maxLength={8} placeholder="Repeat PIN" aria-label="Repeat PIN" value={again} onChange={(e) => { setAgain(e.target.value); setError(null); }} />
          <Select value={idle} onChange={(e) => setIdle(Number(e.target.value))} aria-label="Lock after">
            {IDLE.map((m) => <option key={m} value={m}>after {m} min idle</option>)}
          </Select>
          <button className="primary">Turn on lock</button>
        </form>
      )}
      {error && <p className="error" role="alert">{error}</p>}
    </section>
  );
}
