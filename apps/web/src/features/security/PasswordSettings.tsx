import { useState, type FormEvent } from "react";
import { passwordChangeSchema } from "@fin/shared";
import { api, useApi } from "../../lib/api";
import { PasswordInput } from "../../components/PasswordInput";

export function PasswordSettings() {
  const me = useApi<{ hasRecoveryCode?: boolean }>("/auth/me");
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [changed, setChanged] = useState<{ ok: boolean; text: string } | null>(null);
  const [password, setPassword] = useState("");
  const [code, setCode] = useState<string | null>(null);
  const [codeError, setCodeError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function change(e: FormEvent) {
    e.preventDefault();
    const parsed = passwordChangeSchema.safeParse({ currentPassword: current, newPassword: next });
    if (!parsed.success) return setChanged({ ok: false, text: parsed.error.issues[0]!.message });
    if (next !== again) return setChanged({ ok: false, text: "The two new passwords don't match" });
    try {
      await api("/auth/password", { method: "POST", body: parsed.data });
      setCurrent("");
      setNext("");
      setAgain("");
      setChanged({ ok: true, text: "Password changed." });
    } catch (err) {
      setChanged({ ok: false, text: (err as Error).message });
    }
  }

  async function makeCode(e: FormEvent) {
    e.preventDefault();
    setCodeError(null);
    if (!password) return setCodeError("Enter your password");
    try {
      const r = await api<{ code: string }>("/auth/recovery-code", { method: "POST", body: { password } });
      setCode(r.code);
      setCopied(false);
      setPassword("");
      void me.reload();
    } catch (err) {
      setCodeError((err as Error).message);
    }
  }

  return (
    <section className="card stack">
      <h2>Password</h2>
      <form className="row" onSubmit={change}>
        <PasswordInput autoComplete="current-password" placeholder="Current password" aria-label="Current password" value={current} onChange={(e) => { setCurrent(e.target.value); setChanged(null); }} />
        <PasswordInput autoComplete="new-password" placeholder="New password" aria-label="New password" value={next} onChange={(e) => { setNext(e.target.value); setChanged(null); }} />
        <PasswordInput autoComplete="new-password" placeholder="Repeat new password" aria-label="Repeat new password" value={again} onChange={(e) => { setAgain(e.target.value); setChanged(null); }} />
        <button>Change password</button>
      </form>
      {changed && <p className={changed.ok ? "pos" : "error"} role="status">{changed.text}</p>}

      <h3>Recovery code</h3>
      <p className="muted">
        If you forget your password, this code lets you set a new one.{" "}
        {me.data?.hasRecoveryCode ? "You have one. Making a new code cancels the old one." : <b>You don't have one yet.</b>}
      </p>
      {code ? (
        <div className="stack" role="status">
          <p className="recovery-code">{code}</p>
          <p>Write it down or save it somewhere safe. It won't be shown again.</p>
          <div className="row">
            <button onClick={() => void navigator.clipboard?.writeText(code).then(() => setCopied(true))}>{copied ? "Copied" : "Copy code"}</button>
            <button onClick={() => setCode(null)}>I've saved it</button>
          </div>
        </div>
      ) : (
        <form className="row" onSubmit={makeCode}>
          <PasswordInput autoComplete="current-password" placeholder="Your password" aria-label="Your password, to make a recovery code" value={password} onChange={(e) => { setPassword(e.target.value); setCodeError(null); }} />
          <button>{me.data?.hasRecoveryCode ? "Make a new code" : "Make recovery code"}</button>
        </form>
      )}
      {codeError && <p className="error" role="alert">{codeError}</p>}
    </section>
  );
}
