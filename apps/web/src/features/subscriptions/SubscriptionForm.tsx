import { Select } from "../../components/Select";
import { useMemo, useState, type FormEvent } from "react";
import { Check, ChevronDown, Trash2 } from "lucide-react";
import {
  CADENCES, CADENCE_LABELS, PAYMENT_METHODS, PAYMENT_METHOD_LABELS, SUBSCRIPTION_STATUSES, matchService, subscriptionInputSchema,
  type Category, type PaymentMethod, type ServiceEntry, type SubscriptionItem, type SubscriptionStatus, type CadenceValue,
} from "@fin/shared";
import { api, useApi } from "../../lib/api";
import { localToday, paiseToField, parseRupees } from "../../lib/format";
import { LogoPicker } from "./LogoPicker";
import { ServiceLogo } from "./ServiceLogo";
import { DateField } from "../../components/DateField";
import { MoneyInput } from "../../components/MoneyInput";
import { askConfirm } from "../../components/Dialog";
import { categoryPicture } from "../../components/CategoryPicker";
import { AccountPick, useAccountPick } from "../links/AccountPick";
import { useToast } from "../../components/Toast";

const STATUS_LABEL: Record<SubscriptionStatus, string> = { ACTIVE: "Active", PAUSED: "Paused", CANCELLED: "Cancelled" };
const REMINDERS: { value: string; label: string }[] = [
  { value: "", label: "No reminder" },
  { value: "0", label: "On the day" },
  { value: "1", label: "1 day before" },
  { value: "3", label: "3 days before" },
  { value: "7", label: "7 days before" },
];

type Errors = Partial<Record<"name" | "amount" | "nextDate" | "form", string>>;

/** Prefill for "Track this": a detected subscription becomes an editable draft. */
export type Draft = Partial<Pick<SubscriptionItem, "id" | "name" | "amountPaise" | "cadence" | "nextDate" | "status" | "method" | "categoryId" | "reminderDays" | "notes" | "logoKey" | "domain" | "accountId">>;

export function SubscriptionForm({ draft, onSaved, onClose }: { draft: Draft; onSaved: () => void; onClose: () => void }) {
  const editing = Boolean(draft.id);
  const categories = useApi<Category[]>("/categories");
  const [name, setName] = useState(draft.name ?? "");
  const [logoKey, setLogoKey] = useState(draft.logoKey ?? null);
  const [domain, setDomain] = useState(draft.domain ?? "");
  const [picking, setPicking] = useState(!draft.name);
  const [amount, setAmount] = useState(draft.amountPaise ? paiseToField(draft.amountPaise) : "");
  const [cadence, setCadence] = useState<CadenceValue>(draft.cadence ?? "MONTHLY");
  const [nextDate, setNextDate] = useState(draft.nextDate ?? localToday());
  const [method, setMethod] = useState<PaymentMethod | "">(draft.method ?? "");
  const [categoryId, setCategoryId] = useState(draft.categoryId ?? "");
  const [reminder, setReminder] = useState(draft.reminderDays === null || draft.reminderDays === undefined ? "" : String(draft.reminderDays));
  const [status, setStatus] = useState<SubscriptionStatus>(draft.status ?? "ACTIVE");
  const [notes, setNotes] = useState(draft.notes ?? "");
  const [errors, setErrors] = useState<Errors>({});
  const toast = useToast();
  const account = useAccountPick(draft.accountId, !draft.id);
  const [saving, setSaving] = useState(false);

  // New subscriptions default to the "Subscriptions" category when one exists.
  const defaultCategory = useMemo(() => categories.data?.find((c) => c.name.toLowerCase() === "subscriptions")?.id ?? "", [categories.data]);
  const effectiveCategory = categoryId || (!editing && !draft.categoryId ? defaultCategory : "");

  function pick(s: ServiceEntry) {
    setName(s.name);
    setLogoKey(s.key);
    setDomain(s.domain);
    setPicking(false);
  }
  function custom(n: string) {
    const svc = matchService(n);
    setName(svc?.name ?? n);
    setLogoKey(svc?.key ?? null);
    setDomain(svc?.domain ?? "");
    setPicking(false);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const paise = parseRupees(amount);
    const next: Errors = {};
    if (paise === null) next.amount = "Enter an amount like 499 or 1,499.50";
    const parsed = subscriptionInputSchema.safeParse({
      name,
      amountPaise: paise ?? 0,
      cadence,
      nextDate,
      method: method || undefined,
      categoryId: effectiveCategory || null,
      reminderDays: reminder === "" ? undefined : Number(reminder),
      status,
      notes: notes.trim() || undefined,
      logoKey: logoKey || undefined,
      domain: domain.trim() || undefined,
      accountId: account.value,
    });
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const field = issue.path[0] === "name" ? "name" : issue.path[0] === "nextDate" ? "nextDate" : issue.path[0] === "amountPaise" ? "amount" : "form";
        if (field === "amount" && next.amount) continue;
        next[field] ??= issue.message;
      }
    }
    if (Object.keys(next).length > 0 || !parsed.success) {
      setErrors(next);
      return;
    }
    setErrors({});
    if (editing && draft.accountId && !(await askConfirm({ title: "Save changes?", body: "Charges already in Transactions take the new name and category. Their amounts stay; new charges use the new figures.", yes: "Save" }))) return;
    setSaving(true);
    try {
      if (editing) await api(`/subscriptions/${draft.id}?today=${localToday()}`, { method: "PATCH", body: parsed.data });
      else await api(`/subscriptions?today=${localToday()}`, { method: "POST", body: parsed.data });
      toast({ message: editing ? "Subscription updated" : "Subscription added" });
      onSaved();
    } catch (err) {
      setErrors({ form: (err as Error).message });
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    let drop = false;
    const ok = await askConfirm({
      title: "Delete this subscription?",
      body: "Charges already in Transactions stay as ordinary spending. Nothing new is added.",
      option: { label: "Also delete those charges", onChange: (on) => { drop = on; } },
      yes: "Delete", danger: true,
    });
    if (!ok) return;
    setSaving(true);
    try {
      await api(`/subscriptions/${draft.id}${drop ? "?txns=delete" : ""}`, { method: "DELETE" });
      toast({ message: "Subscription deleted" });
      onSaved();
    } catch (err) {
      setErrors({ form: (err as Error).message });
      setSaving(false);
    }
  }

  if (picking) {
    return <LogoPicker onPick={pick} onCustom={custom} />;
  }

  return (
    <form className="sub-form" onSubmit={submit} noValidate>
      <button type="button" className="service-chip" onClick={() => setPicking(true)} aria-label={`Service: ${name}. Change service`}>
        <ServiceLogo name={name} logoKey={logoKey} domain={domain} size={40} />
        <span><b>{name}</b><small className="muted">Change service</small></span>
        <ChevronDown size={16} aria-hidden />
      </button>
      {errors.name && <p className="field-error" role="alert">{errors.name}</p>}

      {!logoKey && (
        <label>Website for the logo (optional)
          <input value={domain} onChange={(e) => setDomain(e.target.value.trim().toLowerCase())} placeholder="example.com" inputMode="url" autoCapitalize="off" />
        </label>
      )}

      <div className="form-grid">
        <label>Amount (₹)
          <MoneyInput
            value={amount} onChange={(e) => { setAmount(e.target.value); setErrors((p) => ({ ...p, amount: undefined, form: undefined })); }} placeholder="499"
            aria-invalid={Boolean(errors.amount)} aria-describedby={errors.amount ? "amt-err" : undefined}
          />
          {errors.amount && <span id="amt-err" className="field-error">{errors.amount}</span>}
        </label>
        <label>Billed
          <Select value={cadence} onChange={(e) => setCadence(e.target.value as CadenceValue)}>
            {CADENCES.map((c) => <option key={c} value={c}>{CADENCE_LABELS[c]}</option>)}
          </Select>
        </label>
        <label>Next due date
          <DateField aria-label="Next due date" value={nextDate} onChange={(e) => { setNextDate(e.target.value); setErrors((p) => ({ ...p, nextDate: undefined, form: undefined })); }} aria-invalid={Boolean(errors.nextDate)} />
          {errors.nextDate && <span className="field-error">{errors.nextDate}</span>}
        </label>
        <label>Remind me
          <Select value={reminder} onChange={(e) => setReminder(e.target.value)}>
            {REMINDERS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
          </Select>
        </label>
      </div>

      <fieldset className="seg-field">
        <legend>Paid with</legend>
        <div className="seg" role="radiogroup" aria-label="Paid with">
          {PAYMENT_METHODS.map((m) => (
            <label key={m}>
              <input type="radio" name="method" checked={method === m} onChange={() => setMethod(m)} onClick={() => method === m && setMethod("")} />
              {PAYMENT_METHOD_LABELS[m]}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="form-grid">
        <label>Category
          <Select icon={categoryPicture(categories.data)} value={effectiveCategory} onChange={(e) => setCategoryId(e.target.value)}>
            <option value="">No category</option>
            {categories.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </label>
        <label>Status
          <Select value={status} onChange={(e) => setStatus(e.target.value as SubscriptionStatus)}>
            {SUBSCRIPTION_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
          </Select>
        </label>
      </div>

      <AccountPick pick={account} label="Record charges in" hint="Each charge is added to Transactions on its billing date." />

      <label>Notes (optional)
        <input value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} placeholder="Family plan, shared with Ravi" />
      </label>

      {errors.form && <p className="field-error" role="alert">{errors.form}</p>}

      <div className="form-actions">
        {editing && (
          <button type="button" className="link danger-link" disabled={saving} onClick={() => void remove()}><Trash2 size={15} aria-hidden /> Delete</button>
        )}
        <span className="grow" />
        <button type="button" onClick={onClose}>Cancel</button>
        <button className="primary" disabled={saving}><Check size={16} aria-hidden /> {editing ? "Save changes" : "Add subscription"}</button>
      </div>
    </form>
  );
}
