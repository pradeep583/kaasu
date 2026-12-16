import { useState, type FormEvent } from "react";
import { KeyRound, Lock, Mail } from "lucide-react";
import { passwordResetSchema } from "@fin/shared";
import { useAuth } from "../../lib/auth";
import { PasswordInput } from "../../components/PasswordInput";

/** Sets a new password using the recovery code made earlier in Settings. */
export function ForgotPassword({ email: typed, onBack }: { email: string; onBack: () => void }) {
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
