import { Select } from "../../components/Select";
import { useEffect, useMemo, useState, type FormEvent, type KeyboardEvent } from "react";
import { Check, ChevronDown, Trash2, X } from "lucide-react";
import {
  CADENCES, CADENCE_LABELS, PAYMENT_METHODS, PAYMENT_METHOD_LABELS, formatINR, transactionEntrySchema,
  type Account, type CadenceValue, type Category, type CategorySuggestion, type PaymentMethod, type Transaction, type TransactionPage,
} from "@fin/shared";
import { api, useApi } from "../../lib/api";
import { localToday, paiseToField } from "../../lib/format";
import { calculate, isSum } from "../../lib/calc";
import { Keypad } from "../../components/Keypad";
import { CategoryIcon } from "../../components/icons";
import { timeOf } from "./groupByDay";
import { recentPicks } from "./recent";
import { displayName } from "./displayName";
import { DateField } from "../../components/DateField";
import { TimeField } from "../../components/DateField";
import { askConfirm } from "../../components/Dialog";
import "./entry.css";
import type { TagCount } from "./TagManager";
import { SourceBadge, SOURCE_LABELS } from "../links/SourceBadge";

type Errors = Partial<Record<"amount" | "description" | "date" | "account" | "form", string>>;
const LAST_ACCOUNT = "ledgerly.lastAccount";

export function TransactionForm({
  txn, accounts, categories, onSaved, onDeleted,
}: {
  txn: Transaction | null;
  accounts: Account[];
  categories: Category[];
  onSaved: (message: string, amountPaise?: number) => void;
  onDeleted: (deleted: Transaction) => void;
}) {
  const [touch] = useState(() => window.matchMedia("(pointer: coarse), (hover: none)").matches);
  const [typing, setTyping] = useState(false);
  // Open already when there is something in there to see.
  const [more, setMore] = useState(Boolean(txn?.note || txn?.tags.length));
  const editing = txn !== null;
  // Keys are out while you enter the amount and tuck away once you move on, so the rest has room.
  const [keys, setKeys] = useState(!editing);
  const [type, setType] = useState<"DEBIT" | "CREDIT">(txn && txn.amountPaise > 0 ? "CREDIT" : "DEBIT");
  const [amount, setAmount] = useState(txn ? paiseToField(Math.abs(txn.amountPaise)) : "");
  const [description, setDescription] = useState(txn?.description ?? "");
  const [date, setDate] = useState(txn?.date ?? localToday());
  const [time, setTime] = useState(txn ? timeOf(txn.occurredAt) ?? "" : "");
  const [method, setMethod] = useState<PaymentMethod | "">(txn?.method ?? "");
  const [categoryId, setCategoryId] = useState<string | null>(txn?.categoryId ?? null);
  const [touchedCategory, setTouchedCategory] = useState(false);
  const [tags, setTags] = useState<string[]>(txn?.tags ?? []);
  const [tagText, setTagText] = useState("");
  const [note, setNote] = useState(txn?.note ?? "");
  // Starts on the account you used last.
  const [accountId, setAccountId] = useState(() => txn?.accountId ?? (accounts.find((a) => a.id === localStorage.getItem(LAST_ACCOUNT)) ?? accounts[0])?.id ?? "");
  const [history, setHistory] = useState<Transaction[]>([]);
  const [repeat, setRepeat] = useState<CadenceValue | "">("");
  const [suggestion, setSuggestion] = useState<CategorySuggestion | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);

  const visible = useMemo(() => categories.filter((c) => !c.hidden), [categories]);

  useEffect(() => {
    if (!editing) api<TransactionPage>("/transactions?limit=60").then((r) => setHistory(r.items)).catch(() => {});
  }, [editing]);
  const recent = useMemo(() => recentPicks(history, type), [history, type]);

  function useAgain(t: Transaction) {
    setAmount(paiseToField(Math.abs(t.amountPaise)));
    setDescription(t.description);
    if (t.categoryId) { setCategoryId(t.categoryId); setTouchedCategory(true); }
    if (accounts.some((a) => a.id === t.accountId)) setAccountId(t.accountId);
    setMethod(t.method ?? "");
    setErrors({});
  }

  // Ask the server what it would pick while the description is typed. Rules and your corrections win over built-in keywords.
  useEffect(() => {
    if (touchedCategory || description.trim().length < 3) return setSuggestion(null);
    const t = window.setTimeout(() => {
      api<CategorySuggestion>(`/transactions/suggest?description=${encodeURIComponent(description.trim())}&type=${type}`).then(setSuggestion).catch(() => setSuggestion(null));
    }, 350);
    return () => window.clearTimeout(t);
  }, [description, type, touchedCategory]);

  const clear = (k: keyof Errors) => setErrors((e) => ({ ...e, [k]: undefined, form: undefined }));

  // Tags used before, offered as you type.
  const used = useApi<TagCount[]>("/transactions/tags");
  const typed = tagText.trim().replace(/^#/, "").toLowerCase();
  const suggestions = (used.data ?? []).map((t) => t.tag).filter((t) => !tags.includes(t) && t.toLowerCase().includes(typed)).slice(0, 6);

  function addTag(raw: string) {
    const v = raw.trim().replace(/^#/, "").slice(0, 30);
    if (v && !tags.includes(v) && tags.length < 10) setTags([...tags, v]);
    setTagText("");
  }
  function onTagKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" || e.key === ",") { e.preventDefault(); addTag(tagText); }
    else if (e.key === "Backspace" && !tagText && tags.length) setTags(tags.slice(0, -1));
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const paise = calculate(amount);
    const next: Errors = {};
    if (paise === null) next.amount = "Enter an amount like 250 or 1,499.50";
    if (!accountId) next.account = "Add an account first, in Settings";
    // No need to type anything: it's named after the category if you leave it blank.
    const name = description.trim() || categories.find((c) => c.id === categoryId)?.name || (type === "CREDIT" ? "Money in" : "Money out");
    const parsed = transactionEntrySchema.safeParse({
      accountId, type, amountPaise: paise ?? 1, description: name, date, time: time || undefined, method: method || undefined,
      categoryId: categoryId ?? undefined, tags: [...tags, ...(tagText.trim() ? [tagText.trim()] : [])], note: note.trim() || undefined,
      repeat: !editing && repeat ? { cadence: repeat } : undefined,
    });
    if (!parsed.success) {
      for (const i of parsed.error.issues) {
        const k = i.path[0] === "description" ? "description" : i.path[0] === "date" ? "date" : null;
        if (k) next[k] ??= i.message;
      }
    }
    if (Object.keys(next).length || !parsed.success) return setErrors(next);
    setSaving(true);
    try {
      if (editing) {
        await api(`/transactions/${txn.id}`, {
          method: "PATCH",
          body: {
            accountId, type, amountPaise: paise, description: parsed.data.description, date, time: time || null, method: method || null,
            tags: parsed.data.tags, note: note.trim() || null,
            // Only send the category when the person changed it, so an untouched suggestion is not silently confirmed.
            ...(touchedCategory ? { categoryId } : {}),
          },
        });
        onSaved("Transaction updated");
      } else {
        await api("/transactions", { method: "POST", body: parsed.data });
        localStorage.setItem(LAST_ACCOUNT, accountId);
        onSaved(repeat ? `Added. It will repeat ${repeat === "QUARTERLY" || repeat === "HALF_YEARLY" ? "every " : ""}${CADENCE_LABELS[repeat].toLowerCase()}.` : "Transaction added", paise ?? undefined);
      }
    } catch (err) {
      setErrors({ form: (err as Error).message });
      setSaving(false);
    }
  }

  async function remove() {
    if (!txn) return;
    setSaving(true);
    try {
      onDeleted(await api<Transaction>(`/transactions/${txn.id}`, { method: "DELETE" }));
    } catch (err) {
      setErrors({ form: (err as Error).message });
      setSaving(false);
    }
  }

  const amountLong = amount.length > 9;
  const total = isSum(amount) ? calculate(amount) : null;
  // What you'd most likely pick comes first; the order doesn't jump when you tap one.
  const lead = txn?.categoryId ?? suggestion?.categoryId;
  // Then the ones that suit the direction: income categories when money is coming in.
  const rank = (c: Category) => (c.id === lead ? 2 : c.isIncome === (type === "CREDIT") ? 1 : 0);
  const ordered = [...visible].sort((a, b) => rank(b) - rank(a));

  return (
    <form
      className="entry" onSubmit={submit} noValidate
      // While the phone keyboard is up for a text box, the calculator steps aside.
      onFocus={(e) => setTyping(e.target.matches("input:not([type=radio]):not([type=date]):not(.entry-amount-input), textarea"))}
      onBlur={(e) => !e.relatedTarget && setTyping(false)}
    >
      <div
        className="entry-main"
        onClick={(e) => {
          const el = e.target as Element;
          if (el.closest("button, input, select") && !el.closest(".entry-amount, .entry-type")) setKeys(false);
        }}
      >
        {txn?.sourceType && <p className="muted small"><SourceBadge type={txn.sourceType} labelled /> Recorded from your {SOURCE_LABELS[txn.sourceType].toLowerCase()}. Changes here update it too.</p>}
        <div className="seg entry-type" role="radiogroup" aria-label="Type">
          <label><input type="radio" name="type" checked={type === "DEBIT"} onChange={() => setType("DEBIT")} />Money out</label>
          <label><input type="radio" name="type" checked={type === "CREDIT"} onChange={() => setType("CREDIT")} />Money in</label>
        </div>

        <div className="entry-amount">
          <div className={`entry-figure${amountLong ? " long" : ""}`}>
            <span aria-hidden>₹</span>
            {/* The hidden copy of the text sizes the box, so no digit is ever cut off. */}
            <span className="entry-fit" data-value={amount || "0"}>
              <input
                className="entry-amount-input" aria-label="Amount in rupees" value={amount} placeholder="0" size={1}
                onChange={(e) => { setAmount(e.target.value); clear("amount"); }} inputMode={touch ? "none" : "decimal"}
                onClick={() => setKeys(true)} aria-invalid={Boolean(errors.amount)} data-autofocus
              />
            </span>
          </div>
          {total !== null && <output className="entry-total">= {formatINR(total)}</output>}
          {errors.amount && <span className="field-error" role="alert">{errors.amount}</span>}
        </div>

        <div className="entry-block">
          <input className="entry-what" aria-label="Description" value={description} onChange={(e) => { setDescription(e.target.value); clear("description"); }} placeholder="What was it for? (optional)" maxLength={300} enterKeyHint="done" aria-invalid={Boolean(errors.description)} />
          {errors.description && <span className="field-error" role="alert">{errors.description}</span>}
        </div>

        {recent.length > 0 && (
          <div className="entry-recent" role="group" aria-label="Add a recent one again">
            {recent.map((t) => (
              <button key={t.id} type="button" onClick={() => useAgain(t)}>
                <span>{displayName(t.description)}</span>
                <b>{formatINR(Math.abs(t.amountPaise))}</b>
              </button>
            ))}
          </div>
        )}

        <div className="entry-cats" role="radiogroup" aria-label="Category">
          {ordered.map((c) => (
            <button
              key={c.id} type="button" role="radio" aria-checked={categoryId === c.id}
              className={!categoryId && !touchedCategory && suggestion?.categoryId === c.id ? "entry-cat suggested" : "entry-cat"}
              onClick={() => { setCategoryId(categoryId === c.id ? null : c.id); setTouchedCategory(true); }}
            >
              <CategoryIcon name={c.name} icon={c.icon} color={c.color} size={44} />
              <span>{c.name}</span>
            </button>
          ))}
        </div>

        <div className="entry-row">
          <DateField aria-label="Date" value={date} onChange={(e) => { setDate(e.target.value); clear("date"); }} aria-invalid={Boolean(errors.date)} />
          <Select aria-label="Account" value={accountId} onChange={(e) => { setAccountId(e.target.value); clear("account"); }}>
            {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </Select>
        </div>
        {(errors.date || errors.account) && <span className="field-error" role="alert">{errors.date ?? errors.account}</span>}

        <button type="button" className="entry-more" aria-expanded={more} onClick={() => setMore((m) => !m)}>
          More details <ChevronDown size={18} aria-hidden />
        </button>

        {more && (
          <div className="entry-extra sub-form">
            <fieldset className="seg-field">
              <legend>Paid with</legend>
              <div className="seg" role="radiogroup" aria-label="Paid with">
                {PAYMENT_METHODS.map((m) => (
                  <label key={m}>
                    <input type="radio" name="txn-method" checked={method === m} onChange={() => setMethod(m)} onClick={() => method === m && setMethod("")} />
                    {PAYMENT_METHOD_LABELS[m]}
                  </label>
                ))}
              </div>
            </fieldset>
            <label>Time (optional)
              <TimeField aria-label="Time (optional)" value={time} onChange={(e) => setTime(e.target.value)} />
            </label>
            {!editing && (
              <label>Repeat
                <Select value={repeat} onChange={(e) => setRepeat(e.target.value as CadenceValue | "")}>
                  <option value="">Does not repeat</option>
                  {CADENCES.map((c) => <option key={c} value={c}>{CADENCE_LABELS[c]}</option>)}
                </Select>
              </label>
            )}
            <label>Tags (optional)
              <span className="tag-input">
                {tags.map((t) => (
                  <button key={t} type="button" className="tag-chip" onClick={() => setTags(tags.filter((x) => x !== t))} aria-label={`Remove tag ${t}`}>#{t} <X size={12} aria-hidden /></button>
                ))}
                <input value={tagText} onChange={(e) => setTagText(e.target.value)} onKeyDown={onTagKey} onBlur={() => tagText && addTag(tagText)} placeholder={tags.length ? "" : "work, trip, reimbursable"} aria-label="Add a tag" />
              </span>
            </label>
            {suggestions.length > 0 && (
              <div className="tag-suggest" role="group" aria-label="Tags you have used">
                {suggestions.map((t) => <button key={t} type="button" className="tag-chip" onPointerDown={(e) => e.preventDefault()} onClick={() => addTag(t)}>#{t}</button>)}
              </div>
            )}
            <label>Note (optional)
              <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder="Bill no. 4417, shared with Ravi" />
            </label>
          </div>
        )}

        {editing && (
          <button type="button" className="link danger-link entry-delete" disabled={saving} onClick={() => void askConfirm({ title: "Delete this transaction?", body: txn.sourceType === "GOAL" ? "It will be removed from your totals, and the goal's saved amount changes to match." : txn.sourceType === "LOAN" ? "It will be removed from your totals, and the loan counts it as not paid." : "It will be removed from your totals.", yes: "Delete", danger: true }).then((ok) => { if (ok) void remove(); })}><Trash2 size={16} aria-hidden /> Delete transaction</button>
        )}

        {errors.form && <p className="field-error" role="alert">{errors.form}</p>}
      </div>

      <div className="entry-bottom">
        {keys && !typing && <Keypad className="flat" value={amount} onChange={(v) => { setAmount(v); clear("amount"); }} />}
        <button className="primary entry-save" disabled={saving}><Check size={18} aria-hidden /> {editing ? "Save changes" : "Add transaction"}</button>
      </div>
    </form>
  );
}
