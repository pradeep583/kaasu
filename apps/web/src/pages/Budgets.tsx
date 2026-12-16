import { Words } from "../components/Reveal";
import { useState } from "react";
import { Trash2 } from "lucide-react";
import { askConfirm } from "../components/Dialog";
import { formatINR, type AnalyticsSummary, type BudgetRow, type Category, type OverallBudget } from "@fin/shared";
import { api, currentMonth, useApi } from "../lib/api";
import { Draw } from "../components/motion";
import { CategoryIcon } from "../components/icons";
import { Select } from "../components/Select";
import { localToday } from "../lib/format";
import { OverallBudgetCard } from "../features/goals/OverallBudget";
import { MoneyInput } from "../components/MoneyInput";
import { MonthField } from "../components/DateField";

export function Budgets() {
  const [month, setMonth] = useState(currentMonth());
  const budgets = useApi<BudgetRow[]>(`/budgets?month=${month}`);
  const categories = useApi<Category[]>("/categories");
  const [error, setError] = useState<string | null>(null);
  const overall = useApi<OverallBudget>("/overall-budget");
  const [problems, setProblems] = useState<Record<string, string>>({});
  const allocated = budgets.data?.reduce((sum, b) => sum + b.limitPaise, 0) ?? 0;

  const spendCats = categories.data?.filter((c) => !c.isIncome) ?? [];
  const byCat = new Map(budgets.data?.map((b) => [b.categoryId, b]));
  const summary = useApi<AnalyticsSummary>(`/analytics/summary?month=${month}&today=${localToday()}`);
  const spentBy = new Map(summary.data?.byCategory.map((s) => [s.categoryId, s.amountPaise]));
  // Only what matters this month: a limit, or money spent. Anything else is one tap away.
  const [added, setAdded] = useState<string[]>([]);
  const shown = spendCats.filter((c) => byCat.has(c.id) || spentBy.get(c.id) || added.includes(c.id));
  const others = spendCats.filter((c) => !shown.includes(c));

  async function save(categoryId: string, rupees: string) {
    const n = Number(rupees);
    if (!Number.isFinite(n) || n < 0) return setError("Enter a limit in rupees, like 4500.");
    setError(null);
    setProblems(({ [categoryId]: _, ...rest }) => rest);
    try {
      await api("/budgets", { method: "PUT", body: { categoryId, month, limitPaise: Math.round(n * 100) } });
    } catch (e) {
      return setProblems((p) => ({ ...p, [categoryId]: (e as Error).message }));
    }
    void budgets.reload();
  }

  async function remove(c: Category) {
    if (!(await askConfirm({ title: `Remove the ${c.name} budget?`, body: "Your spending stays; only the limit goes.", yes: "Remove", danger: true }))) return;
    await api(`/budgets/${c.id}?month=${month}`, { method: "DELETE" });
    setProblems(({ [c.id]: _, ...rest }) => rest);
    setAdded((a) => a.filter((id) => id !== c.id));
    void budgets.reload();
  }

  async function applySuggestions() {
    const s = await api<{ categoryId: string; limitPaise: number }[]>(`/budgets/suggest?month=${month}`);
    if (!s.length) return setError("There isn't enough history yet. Import a few months of statements first.");
    setError(null);
    const next = new Map(budgets.data?.map((b) => [b.categoryId, b.limitPaise]));
    for (const x of s) next.set(x.categoryId, x.limitPaise);
    const total = [...next.values()].reduce((a, b) => a + b, 0);
    const limit = overall.data?.limitPaise ?? null;
    if (limit !== null && total > limit) return setError(`The suggested limits add up to ${formatINR(total)}, more than your overall budget of ${formatINR(limit)}. Raise that first.`);
    // One at a time, lowering before raising, so the total never passes the overall budget on the way.
    for (const x of [...s].sort((a, b) => a.limitPaise - (byCat.get(a.categoryId)?.limitPaise ?? 0) - (b.limitPaise - (byCat.get(b.categoryId)?.limitPaise ?? 0)))) {
      await api("/budgets", { method: "PUT", body: { categoryId: x.categoryId, month, limitPaise: x.limitPaise } });
    }
    void budgets.reload();
  }

  return (
    <>
      <div className="page-head">
        <div><Words text="Budgets" /></div>
      </div>
      <div className="row">
        <MonthField value={month} onChange={(e) => setMonth(e.target.value)} aria-label="Month" />
        <button type="button" onClick={() => void applySuggestions()}>Suggest limits</button>
      </div>
      {error && <p className="error">{error}</p>}
      <OverallBudgetCard month={month} budget={overall} allocated={allocated} />
      <div className="sheet">
        {shown.length === 0 && <p className="muted">No spending or limits this month yet.</p>}
        {shown.map((c) => {
          const b = byCat.get(c.id);
          const over = b ? b.spentPaise > b.limitPaise : false;
          const p = b && b.limitPaise ? Math.min(100, (b.spentPaise / b.limitPaise) * 100) : 0;
          return (
            <div key={c.id} className="bar-row">
              <div className="between budget-top">
                <span className="cat-label"><CategoryIcon name={c.name} icon={c.icon} color={c.color} />{c.name}</span>
                <span className="budget-edit">
                <MoneyInput
                  className="amount"
                  placeholder="Limit ₹"
                  key={`${c.id}-${b?.limitPaise ?? 0}`}
                  defaultValue={b ? String(b.limitPaise / 100) : ""}
                  onBlur={(e) => e.target.value !== "" && e.target.value !== String((b?.limitPaise ?? 0) / 100) && void save(c.id, e.target.value)}
                  aria-label={`Monthly limit for ${c.name}`}
                />
                {b && <button type="button" className="icon-btn" onClick={() => void remove(c)} aria-label={`Remove ${c.name} budget`}><Trash2 size={16} aria-hidden /></button>}
                </span>
              </div>
              {problems[c.id] && <p className="field-error" role="alert">{problems[c.id]}</p>}
              {(b || spentBy.get(c.id)) && (
                <div className="budget-note small muted">
                  <span>{formatINR(b?.spentPaise ?? spentBy.get(c.id)!)} spent</span>
                  {b && over && <span className="stamp over">OVER BY {formatINR(b.spentPaise - b.limitPaise)}</span>}
                  {b && !over && p >= 100 && <span className="stamp ok">LIMIT REACHED</span>}
                  {b && !over && p >= 80 && p < 100 && <span className="stamp warn">{Math.round(p)}% USED</span>}
                </div>
              )}
              {b && <div className="ink"><Draw pct={p} className={over ? "over" : p >= 80 ? "warn" : ""} /></div>}
            </div>
          );
        })}
        {others.length > 0 && (
          <div className="add-budget">
            <Select value="" onChange={(e) => setAdded((a) => [...a, e.target.value])} aria-label="Add a budget">
              <option value="">Add a budget…</option>
              {others.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </div>
        )}
      </div>
    </>
  );
}
