import type { AnalyticsSummary, BiggestExpense, CategorySlice, MerchantTotal, MonthPoint } from "@fin/shared";

export interface AnalyticsTxn {
  sourceType?: string | null;
 
  id: string;
  date: string; // YYYY-MM-DD
  description: string;
  merchant: string;
  amountPaise: number; // negative = out
  categoryId: string | null;
}
export interface CategoryName { id: string; name: string }

/** Moving money between your own accounts is not income or spending. */
export function withoutTransfers(txns: AnalyticsTxn[], categories: CategoryName[]): AnalyticsTxn[] {
  const transfer = new Set(categories.filter((c) => c.name === "Transfers").map((c) => c.id));
  return txns.filter((t) => t.sourceType !== "GOAL" && !(t.categoryId && transfer.has(t.categoryId)));
}

export const monthOf = (date: string) => date.slice(0, 7);

export function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y!, m! - 1 + by, 1)).toISOString().slice(0, 7);
}

export function daysInMonth(month: string): number {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y!, m!, 0)).getUTCDate();
}

export const expenseOf = (txns: AnalyticsTxn[]) => txns.reduce((s, t) => (t.amountPaise < 0 ? s - t.amountPaise : s), 0);
export const incomeOf = (txns: AnalyticsTxn[]) => txns.reduce((s, t) => (t.amountPaise > 0 ? s + t.amountPaise : s), 0);

export function categorySlices(txns: AnalyticsTxn[], categories: CategoryName[]): CategorySlice[] {
  const names = new Map(categories.map((c) => [c.id, c.name]));
  const sums = new Map<string | null, number>();
  for (const t of txns) {
    if (t.amountPaise >= 0) continue;
    sums.set(t.categoryId, (sums.get(t.categoryId) ?? 0) - t.amountPaise);
  }
  const total = [...sums.values()].reduce((s, v) => s + v, 0);
  return [...sums]
    .map(([categoryId, amountPaise]) => ({
      categoryId,
      name: categoryId ? names.get(categoryId) ?? "Unknown" : "No category",
      amountPaise,
      pct: total ? Math.round((amountPaise / total) * 100) : 0,
    }))
    .sort((a, b) => b.amountPaise - a.amountPaise || a.name.localeCompare(b.name));
}

export function monthlyTrend(txns: AnalyticsTxn[], endMonth: string, months = 6): MonthPoint[] {
  const out: MonthPoint[] = [];
  for (let i = months - 1; i >= 0; i--) {
    const month = shiftMonth(endMonth, -i);
    const inMonth = txns.filter((t) => monthOf(t.date) === month);
    out.push({ month, incomePaise: incomeOf(inMonth), expensePaise: expenseOf(inMonth) });
  }
  return out;
}

const titleCase = (s: string) => s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());

export function topMerchants(txns: AnalyticsTxn[], limit = 5): MerchantTotal[] {
  const by = new Map<string, { amountPaise: number; count: number }>();
  for (const t of txns) {
    if (t.amountPaise >= 0) continue;
    const e = by.get(t.merchant) ?? { amountPaise: 0, count: 0 };
    e.amountPaise -= t.amountPaise;
    e.count++;
    by.set(t.merchant, e);
  }
  return [...by]
    .map(([m, v]) => ({ name: titleCase(m), ...v }))
    .sort((a, b) => b.amountPaise - a.amountPaise || a.name.localeCompare(b.name))
    .slice(0, limit);
}

export function biggestExpense(txns: AnalyticsTxn[]): BiggestExpense | null {
  let best: AnalyticsTxn | null = null;
  for (const t of txns) if (t.amountPaise < 0 && (!best || t.amountPaise < best.amountPaise)) best = t;
  return best ? { id: best.id, description: best.description, date: best.date, amountPaise: -best.amountPaise, categoryId: best.categoryId } : null;
}

/**
 * Average spend per day. For the current month it uses spending up to today over the days elapsed,
 * so an unfinished month is not diluted by days that have not happened.
 */
export function dailyAverage(monthTxns: AnalyticsTxn[], month: string, today: string): { dailyAveragePaise: number; daysCounted: number } {
  const current = monthOf(today) === month;
  const days = current ? Number(today.slice(8, 10)) : daysInMonth(month);
  const counted = current ? monthTxns.filter((t) => t.date <= today) : monthTxns;
  return { dailyAveragePaise: Math.round(expenseOf(counted) / days), daysCounted: days };
}

export function buildSummary(input: {
  txns: AnalyticsTxn[]; // all history
  categories: CategoryName[];
  openingBalancePaise: number;
  month: string;
  today: string;
}): AnalyticsSummary {
  const { categories, month, today, openingBalancePaise } = input;
  const balancePaise = openingBalancePaise + input.txns.reduce((s, t) => s + t.amountPaise, 0); // transfers net out here
  const txns = withoutTransfers(input.txns, categories);
  const mine = txns.filter((t) => monthOf(t.date) === month);
  const incomePaise = incomeOf(mine);
  const expensePaise = expenseOf(mine);
  const savedPaise = incomePaise - expensePaise;
  const prev = txns.filter((t) => monthOf(t.date) === shiftMonth(month, -1));
  return {
    month,
    balancePaise,
    incomePaise,
    expensePaise,
    savedPaise,
    spentPct: incomePaise ? Math.round((expensePaise / incomePaise) * 100) : null,
    savedPct: incomePaise ? Math.round((savedPaise / incomePaise) * 100) : null,
    byCategory: categorySlices(mine, categories),
    trend: monthlyTrend(txns, month),
    topMerchants: topMerchants(mine),
    ...dailyAverage(mine, month, today),
    biggest: biggestExpense(mine),
    previousExpensePaise: prev.length ? expenseOf(prev) : null,
    colorOrder: categorySlices(txns, categories).flatMap((s) => (s.categoryId ? [s.categoryId] : [])),
  };
}
