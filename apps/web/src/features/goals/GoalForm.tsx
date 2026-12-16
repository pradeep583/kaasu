import { calculate } from "../../lib/calc";
import { AmountField } from "../../components/AmountField";
import { Select } from "../../components/Select";
import { useState, type FormEvent } from "react";
import { formatINR, goalCreateSchema, type EmergencyInfo, type GoalKind, type GoalView } from "@fin/shared";
import { api } from "../../lib/api";
import { localToday, paiseToField, parseRupees } from "../../lib/format";
import { CATEGORY_ICONS } from "../../components/icons";
import { DateField } from "../../components/DateField";
import { MoneyInput } from "../../components/MoneyInput";
import { askConfirm } from "../../components/Dialog";
import { AccountPick, useAccountPick } from "../links/AccountPick";
import { useToast } from "../../components/Toast";

const ICONS = ["piggy-bank", "plane", "laptop", "smartphone", "car", "bike", "house", "graduation-cap", "gift", "heart", "camera", "star"];

export function GoalForm({ goal, kind, emergency, onDone, onClose }: { goal?: GoalView; kind: GoalKind; emergency: EmergencyInfo; onDone: () => void; onClose: () => void }) {
  const isFund = kind === "EMERGENCY";
  const essential = emergency.essentialMonthlyPaise;
  const [name, setName] = useState(goal?.name ?? (isFund ? "Emergency fund" : ""));
  const [months, setMonths] = useState(goal?.coverMonths ?? 6);
  // Rounded to the nearest ₹1,000.
  const suggestedTarget = isFund && essential ? Math.round((essential * months) / 100_000) * 100_000 : 0;
  const [target, setTarget] = useState(goal ? paiseToField(goal.targetPaise) : "");
  const [saved, setSaved] = useState("");
  const [deadline, setDeadline] = useState(goal?.deadline ?? "");
  const [icon, setIcon] = useState(goal?.icon ?? (isFund ? "shield-check" : "piggy-bank"));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const toast = useToast();

  async function run(work: () => Promise<unknown>, message: string) {
    setSaving(true);
    try {
      await work();
      toast({ message });
      onDone();
    } catch (e) {
      setError((e as Error).message);
      setSaving(false);
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const targetPaise = target.trim() ? parseRupees(target) : suggestedTarget || null;
    const savedPaise = saved.trim() ? parseRupees(saved) : 0;
    if (!targetPaise) return setError("Enter a target amount, like 50,000.");
    if (savedPaise === null) return setError("Enter what you've saved so far as a number, or leave it empty.");
    const parsed = goalCreateSchema.safeParse({ kind, name, icon, targetPaise, savedPaise, deadline: deadline || undefined, coverMonths: isFund ? months : undefined });
    if (!parsed.success) return setError(parsed.error.issues[0]!.message);
    const d = parsed.data;
    if (goal && d.name !== goal.name) {
      void askConfirm({ title: `Rename to ${d.name}?`, body: "Its entries in Transactions are renamed too. Amounts stay the same.", yes: "Rename" }).then((ok) => { if (ok) save(); });
      return;
    }
    save();
    function save() {
    void run(() =>
      goal
        ? api(`/goals/${goal.id}`, { method: "PATCH", body: { name: d.name, icon, targetPaise, deadline: d.deadline ?? null, coverMonths: d.coverMonths } })
        : api("/goals", { method: "POST", body: d }),
    goal ? "Goal updated" : "Goal added");
    }
  }

  return (
    <form className="plan-form" onSubmit={submit} noValidate>
      <label>Name
        <input value={name} onChange={(e) => { setName(e.target.value); setError(null); }} maxLength={80} placeholder="Goa trip, new laptop" />
      </label>

      {isFund && (
        <label>Cover how many months of essentials?
          <Select value={months} onChange={(e) => setMonths(Number(e.target.value))}>
            {[3, 6, 9, 12].map((m) => <option key={m} value={m}>{m} months</option>)}
          </Select>
          <span className="muted small">{essential ? `Your essentials run about ${formatINR(essential)} a month.` : "Add a full month of spending and Kaasu will suggest a target."}</span>
        </label>
      )}

      <label>Target (₹)
        <MoneyInput value={target} onChange={(e) => { setTarget(e.target.value); setError(null); }} placeholder={suggestedTarget ? `${paiseToField(suggestedTarget)} suggested` : "50,000"} />
      </label>

      {!goal && (
        <label>Already saved (₹, optional)
          <MoneyInput value={saved} onChange={(e) => { setSaved(e.target.value); setError(null); }} placeholder="0" />
        </label>
      )}

      {!isFund && (
        <>
          <label>Target date (optional)
            <DateField clearable aria-label="Target date (optional)" value={deadline} min={localToday()} onChange={(e) => setDeadline(e.target.value)} />
          </label>
          <div className="icon-row" role="group" aria-label="Icon">
            {ICONS.map((i) => {
              const Icon = CATEGORY_ICONS[i]!;
              return <button key={i} type="button" aria-pressed={icon === i} aria-label={i.replace(/-/g, " ")} onClick={() => setIcon(i)}><Icon size={18} aria-hidden /></button>;
            })}
          </div>
        </>
      )}

      {error && <p className="field-error" role="alert">{error}</p>}

      <div className="form-actions">
        {goal && (
          <button type="button" className="link danger-link" disabled={saving} onClick={() => void askConfirm({ title: `Delete ${goal.name}?`, body: "Money set aside for it goes back to your accounts: its saving and withdrawal entries are removed from Transactions. This cannot be undone.", yes: "Delete", danger: true }).then((ok) => { if (ok) void run(() => api(`/goals/${goal.id}`, { method: "DELETE" }), "Goal deleted"); })}>Delete</button>
        )}
        <span style={{ marginLeft: "auto" }} />
        <button type="button" onClick={onClose}>Cancel</button>
        <button type="submit" className="primary" disabled={saving}>{goal ? "Save changes" : isFund ? "Start fund" : "Add goal"}</button>
      </div>
    </form>
  );
}

export function ContributeForm({ goal, onDone }: { goal: GoalView; onDone: (reached: boolean, amountPaise: number) => void }) {
  const [direction, setDirection] = useState<1 | -1>(1);
  const [amount, setAmount] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const pick = useAccountPick(null, true);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const paise = calculate(amount);
    if (!paise) return setError("Enter an amount, like 2,000.");
    setSaving(true);
    try {
      const r = await api<{ reached: boolean }>(`/goals/${goal.id}/contribute?today=${localToday()}`, { method: "POST", body: { amountPaise: paise * direction, accountId: pick.value } });
      onDone(r.reached, paise * direction);
    } catch (err) {
      setError((err as Error).message);
      setSaving(false);
    }
  }

  return (
    <form className="plan-form" onSubmit={submit} noValidate>
      <p className="muted" style={{ margin: 0 }}>{formatINR(goal.savedPaise)} saved of {formatINR(goal.targetPaise)}. Money put aside isn't counted as spending.</p>
      <div className="seg" role="radiogroup" aria-label="Add or take out">
        <label><input type="radio" name="dir" checked={direction === 1} onChange={() => setDirection(1)} />Add money</label>
        <label><input type="radio" name="dir" checked={direction === -1} onChange={() => setDirection(-1)} />Take out</label>
      </div>
      <AmountField value={amount} onChange={(v) => { setAmount(v); setError(null); }} placeholder="2,000" />
      <AccountPick pick={pick} label={direction === 1 ? "Take it from" : "Put it back in"} />
      {error && <p className="field-error" role="alert">{error}</p>}
      <div className="form-actions"><button type="submit" className="primary" disabled={saving}>{direction === 1 ? "Add money" : "Take out"}</button></div>
    </form>
  );
}
