import { useState } from "react";
import { HandCoins, Trash2, Users } from "lucide-react";
import { formatINR, type IouOverview, type IouView } from "@fin/shared";
import { api, useApi } from "../../lib/api";
import { localToday, paiseToField, parseRupees } from "../../lib/format";
import { BottomSheet } from "../../components/BottomSheet";
import { Skeleton } from "../../components/Skeleton";
import { useToast } from "../../components/Toast";
import { IouForm, SplitForm } from "./SplitForm";
import { longDate } from "./labels";
import { MoneyInput } from "../../components/MoneyInput";
import { askConfirm } from "../../components/Dialog";

function PayForm({ iou, onDone }: { iou: IouView; onDone: () => void }) {
  const open = iou.amountPaise - iou.settledPaise;
  const [amount, setAmount] = useState(paiseToField(open));
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="plan-form"
      noValidate
      onSubmit={async (e) => {
        e.preventDefault();
        const paise = parseRupees(amount);
        if (!paise) return setError("Enter the amount paid.");
        try {
          await api(`/ious/${iou.id}/settle`, { method: "POST", body: { amountPaise: paise } });
          onDone();
        } catch (err) {
          setError((err as Error).message);
        }
      }}
    >
      <p className="muted" style={{ margin: 0 }}>{formatINR(open)} still open. Enter less for a part payment.</p>
      <label>Amount paid (₹)
        <MoneyInput value={amount} onChange={(e) => { setAmount(e.target.value); setError(null); }} />
      </label>
      {error && <p className="field-error" role="alert">{error}</p>}
      <div className="form-actions"><button type="submit" className="primary">Record payment</button></div>
    </form>
  );
}

type Open = { type: "split" } | { type: "iou" } | { type: "pay"; iou: IouView } | null;

export function FriendsTab() {
  const data = useApi<IouOverview>("/ious");
  const [open, setOpen] = useState<Open>(null);
  const toast = useToast();

  if (!data.data) {
    return data.error ? <p className="field-error" role="alert">{data.error} <button className="link" onClick={() => void data.reload()}>Try again</button></p> : <Skeleton h={180} />;
  }
  const { people, items, owedToMePaise, iOwePaise } = data.data;
  const known = [...new Set(items.map((i) => i.counterparty))];
  const done = () => {
    setOpen(null);
    void data.reload();
  };

  async function act(work: () => Promise<unknown>, message: string) {
    try {
      await work();
      toast({ message });
    } catch (e) {
      toast({ message: (e as Error).message, type: "error" });
    }
    await data.reload();
  }

  return (
    <>
      <div className="balance-totals">
        <div><span className="muted small">Friends owe you</span><strong className="pos">{formatINR(owedToMePaise)}</strong></div>
        <div><span className="muted small">You owe</span><strong className={iOwePaise ? "neg" : ""}>{formatINR(iOwePaise)}</strong></div>
      </div>
      <div className="goal-actions" style={{ marginBottom: 16 }}>
        <button className="primary" onClick={() => setOpen({ type: "split" })}><Users size={16} aria-hidden />Split a bill</button>
        <button onClick={() => setOpen({ type: "iou" })}><HandCoins size={16} aria-hidden />Lent or borrowed</button>
      </div>

      {items.length === 0 ? (
        <p className="muted">Nothing here yet. Split a bill or note a loan, and Kaasu keeps track of who owes whom.</p>
      ) : (
        <>
          <section className="sheet">
            <div className="sheet-head"><h2>Who owes whom</h2></div>
            {people.length === 0 && <p className="muted">All settled up.</p>}
            {people.map((p) => (
              <div key={p.name} className="person-row">
                <span>
                  <b>{p.name}</b>{" "}
                  {p.netPaise === 0 ? <span className="muted">is even with you</span> : p.netPaise > 0 ? <span className="pos">owes you {formatINR(p.netPaise)}</span> : <span className="neg">· you owe {formatINR(-p.netPaise)}</span>}
                </span>
                <button onClick={() => void askConfirm({ title: `Settle up with ${p.name}?`, body: "Marks everything between you as paid.", yes: "All paid" }).then((ok) => { if (ok) void act(() => api("/ious/settle-person", { method: "POST", body: { counterparty: p.name } }), `Settled up with ${p.name}`); })}>Settle up</button>
              </div>
            ))}
          </section>

          <section className="sheet">
            <div className="sheet-head"><h2>Entries</h2></div>
            {items.map((i) => {
              const left = i.amountPaise - i.settledPaise;
              const overdue = left > 0 && i.dueDate !== null && i.dueDate < localToday();
              const details = [
                i.note,
                i.fromSplit ? "split bill" : null,
                left === 0 ? "settled" : i.settledPaise ? `${formatINR(left)} left` : null,
                i.dueDate && left > 0 ? `${overdue ? "was due" : "due"} ${longDate(i.dueDate)}` : null,
              ].filter(Boolean).join(", ");
              return (
                <div key={i.id} className={`iou-row${left === 0 ? " settled" : ""}`}>
                  <span>
                    {i.direction === "OWED_TO_ME" ? `${i.counterparty} owes you` : `You owe ${i.counterparty}`} <b>{formatINR(i.amountPaise)}</b>
                    <br />
                    <span className={`small ${overdue ? "neg" : "muted"}`}>{details}</span>
                  </span>
                  <span className="goal-actions">
                    {left > 0 && <button onClick={() => setOpen({ type: "pay", iou: i })}>Record payment</button>}
                    <button className="link" aria-label={`Delete entry with ${i.counterparty}, ${formatINR(i.amountPaise)}`} onClick={() => void askConfirm({ title: "Delete this entry?", body: `${i.counterparty}, ${formatINR(i.amountPaise)}`, yes: "Delete", danger: true }).then((ok) => { if (ok) void act(() => api(`/ious/${i.id}`, { method: "DELETE" }), "Entry deleted"); })}><Trash2 size={15} aria-hidden /></button>
                  </span>
                </div>
              );
            })}
          </section>
        </>
      )}

      <BottomSheet open={open !== null} onClose={() => setOpen(null)} title={open?.type === "split" ? "Split a bill" : open?.type === "pay" ? `Payment with ${open.iou.counterparty}` : "Lent or borrowed"}>
        {open?.type === "split" && <SplitForm known={known} onDone={done} />}
        {open?.type === "iou" && <IouForm known={known} onDone={done} />}
        {open?.type === "pay" && <PayForm iou={open.iou} onDone={done} />}
      </BottomSheet>
    </>
  );
}
