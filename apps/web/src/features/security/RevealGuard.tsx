import { useEffect, useState, type FormEvent } from "react";
import { askBiometric, checkPin, readLock } from "./lock";
import { PasswordInput } from "../../components/PasswordInput";
import { Popup } from "../../components/Popup";

let show: ((done: (ok: boolean) => void) => void) | null = null;

/**
 * Before amounts are shown again: when an app lock is set, the fingerprint (or face) is asked for first and
 * the PIN is the fallback. With no lock set, nothing is asked. Resolves true when it is fine to show them.
 */
export async function confirmReveal(userId: string): Promise<boolean> {
  const config = readLock(userId);
  if (!config) return true;
  if (config.credentialId && (await askBiometric(config.credentialId))) return true;
  return new Promise<boolean>((done) => (show ? show(done) : done(false)));
}

/** Put once inside the signed-in app. Shows the PIN box when the fingerprint wasn't used or didn't work. */
export function RevealHost({ userId }: { userId: string }) {
  const [done, setDone] = useState<((ok: boolean) => void) | null>(null);
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    show = (d) => { setPin(""); setError(null); setDone(() => d); };
    return () => { show = null; };
  }, []);
  if (!done) return null;
  const close = (ok: boolean) => { setDone(null); done(ok); };

  async function submit(e: FormEvent) {
    e.preventDefault();
    const config = readLock(userId);
    if (config && (await checkPin(pin, config))) return close(true);
    setPin("");
    setError("Wrong PIN. Try again.");
  }

  return (
    <Popup title="Enter your PIN to show amounts" onClose={() => close(false)}>
      <form className="stack" onSubmit={submit}>
        <PasswordInput inputMode="numeric" autoComplete="off" autoFocus maxLength={8} aria-label="PIN" value={pin} onChange={(e) => { setPin(e.target.value.replace(/\D/g, "")); setError(null); }} />
        {error && <p className="field-error" role="alert">{error}</p>}
        <div className="pop-actions">
          <button type="button" onClick={() => close(false)}>Cancel</button>
          <button className="primary" disabled={pin.length < 4}>Show amounts</button>
        </div>
      </form>
    </Popup>
  );
}
