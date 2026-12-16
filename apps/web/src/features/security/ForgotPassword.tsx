import { useState, type FormEvent } from "react";
import { KeyRound, Lock, Mail } from "lucide-react";
import { otpRequestSchema, otpResetSchema, passwordResetSchema } from "@fin/shared";
import { useAuth } from "../../lib/auth";
import { api } from "../../lib/api";
import { isNativeApp } from "../../lib/native";
import { PasswordInput } from "../../components/PasswordInput";

/** Sets a new password using the recovery code made earlier in Settings. */
function RecoveryCodeReset({ email: typed, onBack }: { email: string; onBack: () => void }) {
  const { resetPassword } = useAuth();
  const [email, setEmail] = useState(typed);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const parsed = passwordResetSchema.safeParse({ email: email.trim(), code: code.trim(), newPassword: password });
    if (!parsed.success) {
      const issue = parsed.error.issues[0]!;
      return setError(issue.path[0] === "email" ? "Enter a valid email address." : issue.message);
    }
    setError(null);
    setBusy(true);
    try {
      await resetPassword(parsed.data.email, parsed.data.code, parsed.data.newPassword);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <form className="auth" onSubmit={submit} noValidate>
      <h2>Set a new password</h2>
      <p className="muted">Use the recovery code you saved from Settings.</p>
      <label className="auth-field">
        <span>Email</span>
        <span className="auth-input">
          <Mail size={18} aria-hidden />
          <input type="email" autoComplete="email" autoCapitalize="none" spellCheck={false} value={email} onChange={(e) => setEmail(e.target.value)} />
        </span>
      </label>
      <label className="auth-field">
        <span>Recovery code</span>
        <span className="auth-input">
          <KeyRound size={18} aria-hidden />
          <input autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="XXXX-XXXX-XXXX-XXXX" value={code} onChange={(e) => setCode(e.target.value)} />
        </span>
      </label>
      <label className="auth-field">
        <span>New password</span>
        <span className="auth-input">
          <Lock size={18} aria-hidden />
          <PasswordInput autoComplete="new-password" placeholder="At least 8 characters" value={password} onChange={(e) => setPassword(e.target.value)} />
        </span>
      </label>
      {error && <p className="auth-alert" role="alert">{error}</p>}
      <button className="primary auth-submit" disabled={busy}>{busy ? "Saving…" : "Save new password"}</button>
      <button type="button" className="link auth-forgot" onClick={onBack}>Back to sign in</button>
    </form>
  );
}

/** Sets a new password with a 6-digit code sent to the email address. */
function EmailCodeReset({ email: typed, onBack }: { email: string; onBack: () => void }) {
  const { resetWithEmailCode } = useAuth();
  const [email, setEmail] = useState(typed);
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function send(e?: FormEvent) {
    e?.preventDefault();
    const parsed = otpRequestSchema.safeParse({ email: email.trim() });
    if (!parsed.success) return setError("Enter a valid email address.");
    setError(null);
    setBusy(true);
    try {
      await api("/auth/otp/request", { method: "POST", body: parsed.data });
      setSent(true);
    } catch (err) {
      setError((err as Error).message);
    }
    setBusy(false);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const parsed = otpResetSchema.safeParse({ email: email.trim(), code, newPassword: password });
    if (!parsed.success) return setError(parsed.error.issues[0]!.message);
    setError(null);
    setBusy(true);
    try {
      await resetWithEmailCode(parsed.data.email, parsed.data.code, parsed.data.newPassword);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  if (!sent) {
    return (
      <form className="auth" onSubmit={send} noValidate>
        <h2>Reset your password</h2>
        <p className="muted">We'll email you a 6-digit code.</p>
        <label className="auth-field">
          <span>Email</span>
          <span className="auth-input">
            <Mail size={18} aria-hidden />
            <input type="email" autoComplete="email" autoCapitalize="none" spellCheck={false} value={email} onChange={(e) => setEmail(e.target.value)} />
          </span>
        </label>
        {error && <p className="auth-alert" role="alert">{error}</p>}
        <button className="primary auth-submit" disabled={busy}>{busy ? "Sending…" : "Email me a code"}</button>
        <button type="button" className="link auth-forgot" onClick={onBack}>Back to sign in</button>
      </form>
    );
  }
  return (
    <form className="auth" onSubmit={submit} noValidate>
      <h2>Enter the code</h2>
      <p className="muted">If {email.trim()} has an account, a code is on its way. It works for 10 minutes.</p>
      <label className="auth-field">
        <span>6-digit code</span>
        <span className="auth-input">
          <KeyRound size={18} aria-hidden />
          <input inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="123456" value={code} onChange={(e) => { setCode(e.target.value.replace(/\D/g, "")); setError(null); }} />
        </span>
      </label>
      <label className="auth-field">
        <span>New password</span>
        <span className="auth-input">
          <Lock size={18} aria-hidden />
          <PasswordInput autoComplete="new-password" placeholder="At least 8 characters" value={password} onChange={(e) => setPassword(e.target.value)} />
        </span>
      </label>
      {error && <p className="auth-alert" role="alert">{error}</p>}
      <button className="primary auth-submit" disabled={busy}>{busy ? "Saving…" : "Save new password"}</button>
      <button type="button" className="link auth-forgot" onClick={() => void send()} disabled={busy}>Send the code again</button>
      <button type="button" className="link auth-forgot" onClick={onBack}>Back to sign in</button>
    </form>
  );
}

/** Forgotten password: by emailed code on the web, or by the saved recovery code (the phone app has no email). */
export function ForgotPassword({ email, onBack }: { email: string; onBack: () => void }) {
  const [way, setWay] = useState<"email" | "recovery">(isNativeApp() ? "recovery" : "email");
  return (
    <>
      {!isNativeApp() && (
        <div className="seg" role="radiogroup" aria-label="Reset with">
          <label><input type="radio" name="reset-way" checked={way === "email"} onChange={() => setWay("email")} />Email code</label>
          <label><input type="radio" name="reset-way" checked={way === "recovery"} onChange={() => setWay("recovery")} />Recovery code</label>
        </div>
      )}
      {way === "email" ? <EmailCodeReset email={email} onBack={onBack} /> : <RecoveryCodeReset email={email} onBack={onBack} />}
    </>
  );
}
