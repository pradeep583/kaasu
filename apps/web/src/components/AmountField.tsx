import { formatINR } from "@fin/shared";
import { calculate, isSum } from "../lib/calc";
import { MoneyInput } from "./MoneyInput";

/** The main money box of a form, with the running total of a sum under it. */
export function AmountField({ value, onChange, error, placeholder = "0" }: { value: string; onChange: (v: string) => void; error?: string | null; placeholder?: string }) {
  const total = isSum(value) ? calculate(value) : null;
  return (
    <div className="amount-wrap">
      <label>Amount
        <span className="amount-card" data-invalid={error ? "true" : undefined}>
          <span className="amount-currency" aria-hidden>₹</span>
          <MoneyInput className="amount-field" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-invalid={Boolean(error)} data-autofocus />
        </span>
      </label>
      {total !== null && <output className="amount-total">= {formatINR(total)}</output>}
      {error && <span className="field-error" role="alert">{error}</span>}
    </div>
  );
}
