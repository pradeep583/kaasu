import { useId, useState, type FormEvent } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useReducedMotion } from "../lib/motion";
import { Eye, EyeOff, Lock, Mail, UserRound } from "lucide-react";
import { isNativeApp } from "../lib/native";
import { CoinStack } from "../components/Coins";
import "./auth.css";
import { hapticSuccess } from "../lib/haptics";
import { useAuth } from "../lib/auth";
import { ForgotPassword } from "../features/security/ForgotPassword";
import { SPRING_DEFAULT } from "../components/motion";

/** Set after the first successful sign-in, so a fresh install opens on "Create account". */
const RETURNING = "ledgerly.returning";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function AuthPage() {
  const { login, register } = useAuth();
  const reduce = useReducedMotion();
  const [mode, setMode] = useState<"login" | "register">(() => (isNativeApp() && !localStorage.getItem(RETURNING) ? "register" : "login"));
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [forgot, setForgot] = useState(false);

  const emailErrId = useId();
  const passwordErrId = useId();

  function switchMode(next: "login" | "register") {
    if (next === mode) return;
    setMode(next);
    setFieldErrors({});
    setError(null);
  }

  function validate(): boolean {
    const nextErrors: { email?: string; password?: string } = {};
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !EMAIL_RE.test(trimmedEmail)) {
      nextErrors.email = "Enter a valid email address.";
    }
    if (!password) {
      nextErrors.password = "Enter your password.";
    } else if (mode === "register" && password.length < 8) {
      nextErrors.password = "Use at least 8 characters.";
    }
    setFieldErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!validate()) return;
    setBusy(true);
    try {
      const trimmedEmail = email.trim();
      if (mode === "login") await login(trimmedEmail, password);
      else await register(trimmedEmail, password, name.trim() || undefined);
      localStorage.setItem(RETURNING, "1");
      hapticSuccess();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const registering = mode === "register";

  return (
    <div className="welcome">
      <div className="welcome-hero">
        <CoinStack once />
        <p className="welcome-brand">Kaasu</p>
        <p className="welcome-line">Your money, made simple.</p>
      </div>

      <div className="welcome-card">
        {forgot ? <ForgotPassword email={email} onBack={() => setForgot(false)} /> : (
        <form className="welcome-form" onSubmit={submit} noValidate>
          <h1>{registering ? "Create account" : "Welcome back"}</h1>

          <AnimatePresence initial={false}>
            {registering && (
              <motion.div
                key="name-field"
                className="welcome-field"
                initial={reduce ? { opacity: 0 } : { opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, transition: { duration: 0.1 } }}
                transition={reduce ? { duration: 0.1 } : SPRING_DEFAULT}
              >
                <UserRound size={20} aria-hidden />
                <input value={name} onChange={(e) => setName(e.target.value)} aria-label="Name (optional)" placeholder="Name (optional)" autoComplete="name" autoCapitalize="words" enterKeyHint="next" />
              </motion.div>
            )}
          </AnimatePresence>

          <div className="welcome-field">
            <Mail size={20} aria-hidden />
            <input
              type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false} enterKeyHint="next" required
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (fieldErrors.email) setFieldErrors((prev) => ({ ...prev, email: undefined }));
              }}
              aria-label="Email" placeholder="Email"
              aria-invalid={Boolean(fieldErrors.email)}
              aria-describedby={fieldErrors.email ? emailErrId : undefined}
            />
          </div>
          {fieldErrors.email && <span id={emailErrId} className="field-error" role="alert">{fieldErrors.email}</span>}

          <div className="welcome-field">
            <Lock size={20} aria-hidden />
            <input
              type={showPassword ? "text" : "password"} required
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (fieldErrors.password) setFieldErrors((prev) => ({ ...prev, password: undefined }));
              }}
              autoComplete={registering ? "new-password" : "current-password"}
              aria-label="Password" placeholder={registering ? "Password (8+ characters)" : "Password"}
              aria-invalid={Boolean(fieldErrors.password)}
              aria-describedby={fieldErrors.password ? passwordErrId : undefined}
            />
            <button type="button" className="icon-btn password-toggle" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? "Hide password" : "Show password"} aria-pressed={showPassword}>
              {showPassword ? <EyeOff size={20} aria-hidden /> : <Eye size={20} aria-hidden />}
            </button>
          </div>
          {fieldErrors.password && <span id={passwordErrId} className="field-error" role="alert">{fieldErrors.password}</span>}

          {!registering && (
            <button type="button" className="link welcome-forgot" onClick={() => { setError(null); setForgot(true); }}>Forgot password?</button>
          )}

          <AnimatePresence>
            {error && (
              <motion.p className="auth-alert" role="alert" initial={reduce ? { opacity: 0 } : { opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}>
                {error}
              </motion.p>
            )}
          </AnimatePresence>

          <button className="primary welcome-submit" disabled={busy}>
            {busy ? "One moment…" : registering ? "Create account" : "Sign in"}
          </button>

          <p className="welcome-switch">
            {registering ? "Have an account?" : "New here?"}
            <button type="button" className="link" onClick={() => switchMode(registering ? "login" : "register")}>{registering ? "Sign in" : "Create account"}</button>
          </p>
        </form>
        )}
      </div>
    </div>
  );
}
