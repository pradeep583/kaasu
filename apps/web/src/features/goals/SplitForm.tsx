import { Select } from "../../components/Select";
import { useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { formatINR, iouCreateSchema, splitInputSchema } from "@fin/shared";
import { api } from "../../lib/api";
import { parseRupees } from "../../lib/format";
import { DateField } from "../../components/DateField";
import { MoneyInput } from "../../components/MoneyInput";

export function SplitForm({ known, onDone }: { known: string[]; onDone: () => void }) {
  const [description, setDescription] = useState("");
  const [total, setTotal] = useState("");
  const [friends, setFriends] = useState<string[]>([]);
  const [draft, setDraft] = useState("");
  const [paidBy, setPaidBy] = useState("me");
  const [equal, setEqual] = useState(true);
  const [shares, setShares] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const totalPaise = parseRupees(total) ?? 0;
  const each = Math.floor(totalPaise / (friends.length + 1));
  const leftover = totalPaise % (friends.length + 1);
  const exact = friends.map((f) => parseRupees(shares[f] ?? "") ?? 0);
  // Matches the server: spare paise go to friends first, you take what remains.
  const friendsTotal = equal ? each * friends.length + Math.min(leftover, friends.length) : exact.reduce((a, b) => a + b, 0);
  const mine = totalPaise - friendsTotal;

  /** Adds what's typed in the friend box, returning the new list. */
  function addFriend(): string[] {
    const name = draft.trim();
    setDraft("");
    if (!name || friends.some((f) => f.toLowerCase() === name.toLowerCase())) return friends;
    const next = [...friends, known.find((k) => k.toLowerCase() === name.toLowerCase()) ?? name];
    setFriends(next);
    setError(null);
    return next;
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const list = addFriend(); // a name typed but not yet added still counts
    const parsed = splitInputSchema.safeParse({ description, totalPaise, friends: list, paidBy, shares: equal ? undefined : list.map((f) => parseRupees(shares[f] ?? "") ?? 0) });
    if (!parsed.success) return setError(parsed.error.issues[0]!.message);
    setSaving(true);
    try {
      await api("/ious/split", { method: "POST", body: parsed.data });
      onDone();
    } catch (err) {
      setError((err as Error).message);
      setSaving(false);
    }
  }

  return (
    <form className="plan-form" onSubmit={submit} noValidate>
      <label>What was it for?
        <input value={description} onChange={(e) => { setDescription(e.target.value); setError(null); }} maxLength={120} placeholder="Dinner, cab, Airbnb" />
      </label>
      <label>Total bill (₹)
        <MoneyInput value={total} onChange={(e) => { setTotal(e.target.value); setError(null); }} placeholder="1,800" />
      </label>
      <label>Who shared it with you?
        <span className="add-friend">
          <input value={draft} list="known-friends" onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addFriend(); } }} placeholder="Friend's name" maxLength={80} />
          <button type="button" onClick={addFriend}>Add</button>
        </span>
      </label>
      <datalist id="known-friends">{known.map((k) => <option key={k} value={k} />)}</datalist>
      {friends.length > 0 && (
        <div className="friend-chips">
          {friends.map((f) => (
            <button key={f} type="button" aria-label={`Remove ${f}`} onClick={() => { setFriends(friends.filter((x) => x !== f)); if (paidBy === f) setPaidBy("me"); }}>{f}<X size={13} aria-hidden /></button>
          ))}
        </div>
      )}
      <label>Who paid?
        <Select value={paidBy} onChange={(e) => setPaidBy(e.target.value)}>
          <option value="me">I paid</option>
          {friends.map((f) => <option key={f} value={f}>{f}</option>)}
        </Select>
      </label>
      <div className="seg" role="radiogroup" aria-label="How to split">
        <label><input type="radio" name="how" checked={equal} onChange={() => setEqual(true)} />Split equally</label>
        <label><input type="radio" name="how" checked={!equal} onChange={() => setEqual(false)} />Exact amounts</label>
      </div>
      {!equal && friends.map((f) => (
        <label key={f}>{f}'s share (₹)
          <MoneyInput value={shares[f] ?? ""} onChange={(e) => { setShares({ ...shares, [f]: e.target.value }); setError(null); }} placeholder="0" />
        </label>
      ))}
      {totalPaise > 0 && friends.length > 0 && (
        <p className="muted" style={{ margin: 0 }} aria-live="polite">
          {mine < 0
            ? "The shares add up to more than the bill."
            : paidBy === "me"
              ? `Your share is ${formatINR(mine)}. Friends owe you ${formatINR(friendsTotal)}.`
              : `You'll owe ${paidBy} ${formatINR(mine)}.`}
        </p>
      )}
      {error && <p className="field-error" role="alert">{error}</p>}
      <div className="form-actions"><button type="submit" className="primary" disabled={saving}>Save split</button></div>
    </form>
  );
}

export function IouForm({ known, onDone }: { known: string[]; onDone: () => void }) {
  const [direction, setDirection] = useState<"OWED_TO_ME" | "I_OWE">("OWED_TO_ME");
  const [who, setWho] = useState("");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    // Reuse the spelling already on file, so "asha" and "Asha" read as one person.
    const counterparty = known.find((k) => k.toLowerCase() === who.trim().toLowerCase()) ?? who;
    const parsed = iouCreateSchema.safeParse({ counterparty, direction, amountPaise: parseRupees(amount) ?? 0, note: note.trim() || undefined, dueDate: dueDate || undefined });
    if (!parsed.success) return setError(parsed.error.issues[0]!.message);
    setSaving(true);
    try {
      await api("/ious", { method: "POST", body: parsed.data });
      onDone();
    } catch (err) {
      setError((err as Error).message);
      setSaving(false);
    }
  }

  return (
    <form className="plan-form" onSubmit={submit} noValidate>
      <div className="seg" role="radiogroup" aria-label="Which way">
        <label><input type="radio" name="way" checked={direction === "OWED_TO_ME"} onChange={() => setDirection("OWED_TO_ME")} />I lent</label>
        <label><input type="radio" name="way" checked={direction === "I_OWE"} onChange={() => setDirection("I_OWE")} />I borrowed</label>
      </div>
      <label>{direction === "OWED_TO_ME" ? "Lent to" : "Borrowed from"}
        <input value={who} list="known-people" onChange={(e) => { setWho(e.target.value); setError(null); }} maxLength={80} placeholder="Name" />
      </label>
      <datalist id="known-people">{known.map((k) => <option key={k} value={k} />)}</datalist>
      <label>Amount (₹)
        <MoneyInput value={amount} onChange={(e) => { setAmount(e.target.value); setError(null); }} placeholder="500" />
      </label>
      <label>Note (optional)
        <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder="Concert tickets" />
      </label>
      <label>Pay back by (optional)
        <DateField clearable aria-label="Pay back by (optional)" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
      </label>
      {error && <p className="field-error" role="alert">{error}</p>}
      <div className="form-actions"><button type="submit" className="primary" disabled={saving}>Save</button></div>
    </form>
  );
}
