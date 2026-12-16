import { useState } from "react";
import { Trash2 } from "lucide-react";
import { askConfirm } from "../../components/Dialog";
import { formatINR, type AnalyticsSummary, type OverallBudget } from "@fin/shared";
import { api, useApi } from "../../lib/api";
import { localToday, paiseToField, parseRupees } from "../../lib/format";
import { Draw } from "../../components/motion";
import { MoneyInput } from "../../components/MoneyInput";

/** One limit for everything you spend in a month, alongside the per-category ones. */
export function OverallBudgetCard({ month, budget, allocated }: { month: string; budget: { data: OverallBudget | null; reload: () => Promise<void> }; allocated: number }) {
  const summary = useApi<AnalyticsSummary>(`/analytics/summary?month=${month}&today=${localToday()}`);
  const [error, setError] = useState<string | null>(null);
  if (!budget.data) return null;
  const limit = budget.data.limitPaise;
  const spent = summary.data?.expensePaise ?? 0;
  const pct = limit ? (spent / limit) * 100 : 0;
  const tone = limit && spent > limit ? "over" : pct >= 80 ? "warn" : "";

  async function remove() {
    if (!(await askConfirm({ title: "Remove the overall budget?", body: "Category budgets stay as they are.", yes: "Remove", danger: true }))) return;
    await save("");
  }

  async function save(text: string) {
    const trimmed = text.trim();
    const next = trimmed ? parseRupees(trimmed) : null;
    if (trimmed && !next) return setError("Enter a limit in rupees, like 30,000.");
    if (next === limit) return setError(null);
    try {
      await api("/overall-budget", { method: "PUT", body: { limitPaise: next } });
      setError(null);
      await budget.reload();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <div className="sheet">
      <div className="bar-row">
        <div className="between">
          <span>
            <b>Overall monthly budget</b>
            <br />
            <span className="muted small">{limit ? `${formatINR(spent)} spent of ${formatINR(limit)}${spent > limit ? `, ${formatINR(spent - limit)} over` : ""}` : "One limit for all spending"}</span>
          </span>
          <span className="budget-edit">
          <MoneyInput className="amount" placeholder="Limit ₹" key={limit ?? 0} defaultValue={limit ? paiseToField(limit) : ""} onBlur={(e) => void save(e.target.value)} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} aria-label="Overall monthly budget" />
          {limit !== null && <button type="button" className="icon-btn" onClick={() => void remove()} aria-label="Remove overall budget"><Trash2 size={16} aria-hidden /></button>}
          </span>
        </div>
        {limit !== null && <div className="ink"><Draw pct={Math.min(100, pct)} className={tone} /></div>}
        {(limit !== null || allocated > 0) && (
          <p className="budget-note small muted">
            <span>Allocated to categories: {formatINR(allocated)}</span>
            {limit !== null && <span className={limit < allocated ? "neg" : ""}>{limit < allocated ? `${formatINR(allocated - limit)} more than overall` : `Remaining: ${formatINR(limit - allocated)}`}</span>}
          </p>
        )}
        {error && <p className="error" role="alert">{error}</p>}
      </div>
    </div>
  );
}
