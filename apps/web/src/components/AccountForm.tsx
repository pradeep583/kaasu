import { Select } from "./Select";
import { useState, type FormEvent } from "react";
import { ACCOUNT_TYPES, ACCOUNT_TYPE_LABELS, type Account } from "@fin/shared";
import { api } from "../lib/api";

export function AccountForm({ onCreated }: { onCreated: () => void }) {
  const [name, setName] = useState("");
  const [type, setType] = useState<Account["type"]>("BANK");
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await api("/accounts", { method: "POST", body: { name, type, currency: "INR", openingBalancePaise: 0 } });
      setName("");
      onCreated();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <form className="row account-form" onSubmit={submit}>
      <input aria-label="Account name" placeholder="e.g. HDFC Savings" value={name} onChange={(e) => setName(e.target.value)} required />
      <Select aria-label="Account type" value={type} onChange={(e) => setType(e.target.value as Account["type"])}>
        {ACCOUNT_TYPES.map((t) => (
          <option key={t} value={t}>
            {ACCOUNT_TYPE_LABELS[t]}
          </option>
        ))}
      </Select>
      <button className="primary">Add account</button>
      {error && <span className="error">{error}</span>}
    </form>
  );
}
