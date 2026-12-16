import { useState } from "react";
import type { Account } from "@fin/shared";
import { useApi } from "../../lib/api";
import { Select } from "../../components/Select";

/**
 * Which account money is recorded in. A new record starts on the first account; an existing one keeps what
 * it had, so editing never starts recording by surprise. `value` is null when nothing should be recorded.
 */
export function useAccountPick(saved: string | null | undefined, isNew: boolean) {
  const accounts = useApi<Account[]>("/accounts");
  const [chosen, setChosen] = useState<string | undefined>(undefined);
  const value = chosen ?? (isNew ? accounts.data?.[0]?.id ?? "" : saved ?? "");
  return { value: value || null, choose: setChosen, accounts: accounts.data ?? [] };
}

export function AccountPick({ pick, label, hint }: { pick: ReturnType<typeof useAccountPick>; label: string; hint?: string }) {
  if (pick.accounts.length === 0) return <p className="muted small">Add a transaction first to set up an account. Then this can be recorded in Transactions.</p>;
  return (
    <label>{label}
      <Select value={pick.value ?? ""} onChange={(e) => pick.choose(e.target.value)}>
        {pick.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        <option value="">Don't record it</option>
      </Select>
      {hint && <span className="muted small">{hint}</span>}
    </label>
  );
}
