import { FeedbackSettings } from "../components/FeedbackSettings";
import { MotionSettings } from "../components/MotionSettings";
import { Select } from "../components/Select";
import { Words } from "../components/Reveal";
import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { Bell, ChevronLeft, ChevronRight, CircleHelp, Database, Landmark, Palette, ShieldCheck } from "lucide-react";
import "./settings.css";
import { ACCOUNT_TYPE_LABELS, type Account, type Category, type Rule } from "@fin/shared";
import { api, useApi } from "../lib/api";
import { useAuth } from "../lib/auth";
import { AccountForm } from "../components/AccountForm";
import { ThemePicker } from "../components/ThemePicker";
import { ThemeCustomizer } from "../components/ThemeCustomizer";
import { CategoryManager } from "../features/categories/CategoryManager";
import { SecuritySettings } from "../features/security/SecuritySettings";
import { PasswordSettings } from "../features/security/PasswordSettings";
import { startTour } from "../features/tour/tourState";
import { DataSettings } from "../features/data/DataSettings";
import { NotificationSettings } from "../features/reminders/ReminderBell";
import { askConfirm } from "../components/Dialog";
import { useToast } from "../components/Toast";
import { forgetLocalData } from "../lib/forgetLocal";
import { categoryPicture } from "../components/CategoryPicker";

function RulesCard() {
  const rules = useApi<Rule[]>("/rules");
  const categories = useApi<Category[]>("/categories");
  const [match, setMatch] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const nameOf = (id: string) => categories.data?.find((c) => c.id === id)?.name ?? "…";

  async function add(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNote(null);
    try {
      const r = await api<{ applied: number }>("/rules", { method: "POST", body: { match, categoryId } });
      setNote(r.applied > 0 ? `Rule added. It categorized ${r.applied} existing transaction${r.applied === 1 ? "" : "s"}.` : "Rule added. It will apply to future imports.");
      setMatch("");
      void rules.reload();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function remove(id: string) {
    await api(`/rules/${id}`, { method: "DELETE" });
    void rules.reload();
  }

  return (
    <section className="card stack">
      <h2>Auto-categorize rules</h2>
      <p className="muted">When a transaction contains this text, Kaasu picks the category for you. Rules win over what it has learned from your corrections.</p>
      {rules.data?.map((r) => (
        <div key={r.id} className="between list-row">
          <span>Contains <b>“{r.match}”</b> <span className="muted">→ {nameOf(r.categoryId)}</span></span>
          <button className="link" onClick={() => void remove(r.id)}>Remove</button>
        </div>
      ))}
      <form className="row" onSubmit={add}>
        <input value={match} onChange={(e) => setMatch(e.target.value)} placeholder="Text to look for, e.g. swiggy" required minLength={2} maxLength={80} aria-label="Text to look for" />
        <Select icon={categoryPicture(categories.data)} value={categoryId} onChange={(e) => setCategoryId(e.target.value)} required aria-label="Category">
          <option value="">Choose a category</option>
          {categories.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
        <button className="primary">Add rule</button>
      </form>
      {note && <p className="pos" role="status">{note}</p>}
      {error && <p className="error" role="alert">{error}</p>}
    </section>
  );
}

function AccountsCard() {
  const accounts = useApi<Account[]>("/accounts");

  async function removeAccount(id: string) {
    if (!(await askConfirm({ title: "Delete this account?", body: "All its transactions are deleted too.", yes: "Delete", danger: true }))) return;
    await api(`/accounts/${id}`, { method: "DELETE" });
    void accounts.reload();
  }

  return (
    <section className="card stack">
      <h2>Accounts</h2>
      {accounts.data?.map((a) => (
        <div key={a.id} className="between list-row">
          <span>{a.name} <span className="muted small">({ACCOUNT_TYPE_LABELS[a.type]})</span></span>
          <button className="link" onClick={() => void removeAccount(a.id)}>Delete</button>
        </div>
      ))}
      <AccountForm onCreated={() => void accounts.reload()} />
    </section>
  );
}

function DeleteMe() {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function deleteEverything() {
    setBusy(true);
    setError(null);
    try {
      await api("/auth/data", { method: "DELETE", body: { confirm } });
      await forgetLocalData();
      toast({ message: "Everything has been deleted" });
      navigate("/");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function deleteAccount() {
    if (!(await askConfirm({ title: "Delete your account too?", body: "Your sign-in and all your data are removed for good.", yes: "Delete account", danger: true }))) return;
    try {
      await api("/auth/me", { method: "DELETE" });
      await forgetLocalData();
      await logout().catch(() => undefined);
      navigate("/"); // no page reload: the phone may still be saving the change
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <section className="card stack danger-zone">
      <h2>Delete everything</h2>
      <p className="muted">Removes your transactions, accounts, budgets, goals, subscriptions, loans, investments, rules and your own categories. You stay signed in, and your settings and app lock stay. Type DELETE to confirm.</p>
      <div className="row"><input value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="DELETE" aria-label="Type DELETE to confirm" /><button className="danger" disabled={confirm !== "DELETE" || busy} onClick={() => void deleteEverything()}>Delete everything</button></div>
      <button type="button" className="link danger-link" onClick={() => void deleteAccount()}>Delete my account too</button>
      {error && <p className="error">{error}</p>}
    </section>
  );
}

/** One short page per subject, so nothing is ten screens down. */
const GROUPS = {
  look: { label: "Look and feel", hint: "Theme, motion, vibration", icon: Palette, body: () => <><ThemePicker /><ThemeCustomizer /><MotionSettings /><FeedbackSettings /></> },
  security: { label: "Security", hint: "App lock and password", icon: ShieldCheck, body: () => <><SecuritySettings /><PasswordSettings /></> },
  accounts: { label: "Accounts and categories", hint: "Banks, categories, rules", icon: Landmark, body: () => <><AccountsCard /><CategoryManager /><RulesCard /></> },
  reminders: { label: "Reminders", hint: "Bills that are due", icon: Bell, body: () => <NotificationSettings /> },
  data: { label: "Your data", hint: "Backup, export, delete", icon: Database, body: () => <><DataSettings /><DeleteMe /></> },
} as const;

export function Settings() {
  const { group } = useParams();
  if (group) {
    const g = GROUPS[group as keyof typeof GROUPS];
    if (!g) return <Navigate to="/settings" replace />;
    return (
      <>
        <Link to="/settings" className="settings-back"><ChevronLeft size={20} aria-hidden />Settings</Link>
        <Words text={g.label} />
        {g.body()}
      </>
    );
  }
  return (
    <>
      <Words text="Settings" />
      <nav className="settings-menu card" aria-label="Settings">
        {Object.entries(GROUPS).map(([key, g]) => (
          <Link key={key} to={`/settings/${key}`}>
            <g.icon size={22} aria-hidden />
            <span><b>{g.label}</b><small className="muted">{g.hint}</small></span>
            <ChevronRight size={18} aria-hidden className="muted" />
          </Link>
        ))}
        <button type="button" onClick={startTour}>
          <CircleHelp size={22} aria-hidden />
          <span><b>Show the tour again</b><small className="muted">What Kaasu can do</small></span>
          <ChevronRight size={18} aria-hidden className="muted" />
        </button>
      </nav>
    </>
  );
}
