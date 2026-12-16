import { formatINR } from "@fin/shared";

export interface MonthlySpend {
  categoryId: string;
  month: string; // YYYY-MM
  spentPaise: number; // positive number = amount spent
}

function median(nums: number[]): number {
  const s = [...nums].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
}

/** Last `count` full months before `currentMonth` (YYYY-MM), most recent first. */
export function previousMonths(currentMonth: string, count: number): string[] {
  const [y, m] = currentMonth.split("-").map(Number);
  const out: string[] = [];
  for (let i = 1; i <= count; i++) {
    const d = new Date(Date.UTC(y, m - 1 - i, 1));
    out.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`);
  }
  return out;
}

/**
 * Suggest a limit per category: the median of the previous months' spend (months with no
 * spend count as zero), rounded up to the next Rs 100. Categories with no spend are skipped.
 */
export function suggestBudgets(rows: MonthlySpend[], months: string[]): Map<string, number> {
  const perCategory = new Map<string, Map<string, number>>();
  for (const r of rows) {
    if (!months.includes(r.month)) continue;
    const m = perCategory.get(r.categoryId) ?? new Map<string, number>();
    m.set(r.month, (m.get(r.month) ?? 0) + r.spentPaise);
    perCategory.set(r.categoryId, m);
  }
  const out = new Map<string, number>();
  for (const [categoryId, byMonth] of perCategory) {
    const values = months.map((mo) => byMonth.get(mo) ?? 0);
    const med = median(values);
    if (med <= 0) continue;
    out.set(categoryId, Math.ceil(med / 10_000) * 10_000);
  }
  return out;
}

/**
 * Category budgets may not add up to more than the overall one. Returns why a change isn't allowed, or null.
 * Lowering a figure is always fine, so budgets set before this rule can be brought back into line.
 */
export function categoryLimitProblem(overall: number | null, others: number, next: number, current: number | null): string | null {
  if (overall === null || others + next <= overall || (current !== null && next <= current)) return null;
  return `That's over your overall budget. You can give this category up to ${formatINR(Math.max(0, overall - others))}.`;
}

export function overallLimitProblem(next: number | null, allocated: number, current: number | null): string | null {
  if (next === null || next >= allocated || (current !== null && next >= current)) return null;
  return `Your category budgets add up to ${formatINR(allocated)}, so the overall budget can't be lower than that.`;
}
