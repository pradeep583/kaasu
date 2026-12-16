import { useState, type FormEvent } from "react";
import { formatINR, loanInputSchema, monthlyEmi, type LoanView } from "@fin/shared";
import { api } from "../../lib/api";
import { localToday, paiseToField, parseRupees } from "../../lib/format";
import { DateField } from "../../components/DateField";
import { MoneyInput } from "../../components/MoneyInput";
import { askConfirm } from "../../components/Dialog";
import { AccountPick, useAccountPick } from "../links/AccountPick";

export function LoanForm({ loan, onDone, onClose }: { loan?: LoanView; onDone: (message: string) => void; onClose: () => void }) {
  const [name, setName] = useState(loan?.name ?? "");
  const [amount, setAmount] = useState(loan ? paiseToField(loan.principalPaise) : "");
  const [rate, setRate] = useState(loan ? String(loan.annualRatePct) : "");
  const [months, setMonths] = useState(loan ? String(loan.months) : "");
  const [first, setFirst] = useState(loan?.firstPaymentDate ?? localToday());
  const [emi, setEmi] = useState(loan ? paiseToField(loan.emiPaise) : "");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const pick = useAccountPick(loan?.accountId, !loan);
  const [received, setReceived] = useState(!loan);
  const principal = parseRupees(amount) ?? 0;
  const worked = principal > 0 && rate.trim() && Number(months) > 0 ? monthlyEmi(principal, Number(rate), Number(months)) : null;
  const edit = (set: (v: string) => void) => (e: { target: { value: string } }) => {
    set(e.target.value);
    setError(null);
  };

  async function run(work: () => Promise<unknown>, message: string) {
    setSaving(true);
    try {
      await work();
      onDone(message);
    } catch (e) {
      setError((e as Error).message);
      setSaving(false);
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const own = emi.trim() ? parseRupees(emi) : undefined;
    if (own === null) return setError("Enter the monthly payment as a number, or leave it empty.");
    const parsed = loanInputSchema.safeParse({
      name,
      principalPaise: principal,
      annualRatePct: rate.trim() ? Number(rate) : NaN,
      months: months.trim() ? Number(months) : NaN,
      firstPaymentDate: first,
      emiPaise: own,
      accountId: pick.value,
      received: !loan && received,
    });
    if (!parsed.success) return setError(parsed.error.issues[0]!.message);
    const save = () => void run(
      () => (loan ? api(`/loans/${loan.id}?today=${localToday()}`, { method: "PUT", body: parsed.data }) : api(`/loans?today=${localToday()}`, { method: "POST", body: parsed.data })),
      loan ? "Loan updated" : "Loan added",
    );
    if (loan?.accountId) {
      void askConfirm({ title: "Save changes to this loan?", body: "Its entries in Transactions take the new name and account. Payments already made keep their amounts; the next ones use the new figures.", yes: "Save" }).then((ok) => { if (ok) save(); });
    } else save();
  }

  function remove() {
    let keep = false;
    void askConfirm({
      title: "Delete this loan?",
      body: "Its entries in Transactions are removed too, and balances and budgets are worked out again.",
      option: { label: "Keep those transactions", onChange: (on) => { keep = on; } },
      yes: "Delete", danger: true,
    }).then((ok) => { if (ok) void run(() => api(`/loans/${loan!.id}${keep ? "?txns=keep" : ""}`, { method: "DELETE" }), "Loan deleted"); });
  }

  return (
    <form className="plan-form" onSubmit={submit} noValidate>
      <label>Name
        <input value={name} onChange={edit(setName)} maxLength={80} placeholder="Home loan, bike EMI" />
      </label>
      <label>Amount borrowed (₹)
        <MoneyInput value={amount} onChange={edit(setAmount)} placeholder="5,00,000" />
      </label>
      <label>Interest rate (% a year)
        <input value={rate} onChange={edit(setRate)} inputMode="decimal" placeholder="9.5 (0 for no-cost)" />
      </label>
      <label>Number of monthly payments
        <input value={months} onChange={edit(setMonths)} inputMode="numeric" placeholder="60" />
      </label>
      <label>First payment date
        <DateField aria-label="First payment date" value={first} onChange={edit(setFirst)} />
      </label>
      <label>Monthly payment (₹, optional)
        <MoneyInput value={emi} onChange={edit(setEmi)} placeholder={worked ? `${paiseToField(worked)} worked out` : "Worked out for you"} />
        <span className="muted small">{worked ? `Works out to ${formatINR(worked)} a month. Type your bank's figure if it differs.` : "Leave empty and Kaasu works it out."}</span>
      </label>

      <AccountPick pick={pick} label="Record payments in" hint="Each monthly payment is added to Transactions on its date." />
      {!loan && pick.value && <label className="check"><input type="checkbox" checked={received} onChange={(e) => setReceived(e.target.checked)} /> Add the amount borrowed as money received</label>}

      {error && <p className="field-error" role="alert">{error}</p>}
      <div className="form-actions">
        <button className="primary" disabled={saving}>{saving ? "Saving…" : loan ? "Save changes" : "Add loan"}</button>
        <button type="button" onClick={onClose}>Cancel</button>
        {loan && (
          <button type="button" className="link danger-link" disabled={saving} onClick={remove}>Delete</button>
        )}
      </div>
    </form>
  );
}
