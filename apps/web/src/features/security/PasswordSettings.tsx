import { useState, type FormEvent } from "react";
import { passwordChangeSchema } from "@fin/shared";
import { api, useApi } from "../../lib/api";
import { PasswordInput } from "../../components/PasswordInput";
import { isNativeApp } from "../../lib/native";
import { otpVerifySchema } from "@fin/shared";

export function PasswordSettings() {
  const me = useApi<{ hasRecoveryCode?: boolean; emailVerified?: boolean }>("/auth/me");
  const [mailState, setMailState] = useState<"idle" | "sent">("idle");
  const [mailCode, setMailCode] = useState("");
  const [mailMsg, setMailMsg] = useState<string | null>(null);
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

  async function sendMailCode() {
    setMailMsg(null);
    try {
      await api("/auth/otp/send-verify", { method: "POST", body: {} });
      setMailState("sent");
    } catch (err) {
      setMailMsg((err as Error).message);
    }
  }
  async function checkMailCode(e: FormEvent) {
    e.preventDefault();
    const parsed = otpVerifySchema.safeParse({ code: mailCode });
    if (!parsed.success) return setMailMsg(parsed.error.issues[0]!.message);
    try {
      await api("/auth/otp/verify", { method: "POST", body: parsed.data });
      setMailState("idle");
      setMailCode("");
      void me.reload();
    } catch (err) {
      setMailMsg((err as Error).message);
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

      {!isNativeApp() && (
        <>
          <h3>Email</h3>
          {me.data?.emailVerified ? <p className="pos" role="status">Your email is verified. You can reset your password with a code sent to it.</p> : mailState === "sent" ? (
            <form className="row" onSubmit={checkMailCode}>
              <input inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="6-digit code" aria-label="6-digit code" value={mailCode} onChange={(e) => { setMailCode(e.target.value.replace(/\D/g, "")); setMailMsg(null); }} />
              <button className="primary">Verify</button>
              <button type="button" onClick={() => void sendMailCode()}>Send again</button>
            </form>
          ) : (
            <div className="row"><p className="muted">Confirm your email to use it for password resets.</p><button onClick={() => void sendMailCode()}>Email me a code</button></div>
          )}
          {mailMsg && <p className="error" role="alert">{mailMsg}</p>}
        </>
      )}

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
