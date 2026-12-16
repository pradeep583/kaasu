import { formatINR, type Insight, type InsightReport, type PeriodSummary, type SubscriptionItem } from "@fin/shared";
import { categorySlices, daysInMonth, expenseOf, monthOf, shiftMonth, withoutTransfers, type AnalyticsTxn, type CategoryName } from "./analytics";

/**
 * Insights are explainable rules over your own aggregates: every card can be traced to numbers you can
 * check. Nothing is sent to an outside model.
 */
export interface InsightInput {
  txns: AnalyticsTxn[];
  categories: CategoryName[];
  budgets: { categoryId: string; limitPaise: number }[]; // for the current month
  subscriptions: SubscriptionItem[];
  today: string;
  overallBudgetPaise?: number | null;
}

const DAY = 86_400_000;
const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const shortDate = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const median = (n: number[]) => {
  const s = [...n].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};

export function budgetWarnings({ txns, categories, budgets, today, overallBudgetPaise }: InsightInput): Insight[] {
  const month = monthOf(today);
  const daysLeft = daysInMonth(month) - Number(today.slice(8, 10));
  const left = daysLeft === 0 ? "on the last day of the month" : `with ${daysLeft} ${daysLeft === 1 ? "day" : "days"} left`;
  const out: Insight[] = [];
  const limits = budgets.map((b) => ({ key: b.categoryId, name: categories.find((c) => c.id === b.categoryId)?.name ?? "a category", limitPaise: b.limitPaise, spent: expenseOf(txns.filter((t) => t.categoryId === b.categoryId && monthOf(t.date) === month)) }));
  if (overallBudgetPaise) limits.unshift({ key: "overall", name: "Monthly", limitPaise: overallBudgetPaise, spent: expenseOf(txns.filter((t) => monthOf(t.date) === month)) });
  for (const b of limits) {
    if (b.limitPaise <= 0) continue;
    const { name, spent } = b;
    const overall = b.key === "overall";
    const pct = Math.round((spent / b.limitPaise) * 100);
    if (spent > b.limitPaise) {
      out.push({ id: `budget-${b.key}`, kind: "budget", severity: "critical", title: overall ? "You're over your monthly budget" : `${name} is over budget`, detail: `You've spent ${formatINR(spent)} against ${formatINR(b.limitPaise)}, ${formatINR(spent - b.limitPaise)} over, ${left}.`, link: "/budgets" });
    } else if (spent === b.limitPaise) {
      out.push({ id: `budget-${b.key}`, kind: "budget", severity: "info", title: overall ? "Your monthly budget is fully used" : `${name} budget is fully used`, detail: `You've spent exactly ${formatINR(b.limitPaise)}, ${left}.`, link: "/budgets" });
    } else if (pct >= 80) {
      out.push({ id: `budget-${b.key}`, kind: "budget", severity: "warning", title: `${pct}% of your ${overall ? "monthly" : name} budget is used`, detail: `${formatINR(b.limitPaise - spent)} remains ${left}.`, link: "/budgets" });
    }
  }
  return out;
}

/** An expense in the last 30 days far above what is normal for its category (needs at least 4 earlier ones to know "normal"). */
export function unusualSpends({ txns, categories, today }: InsightInput): Insight[] {
  const since = addDays(today, -30);
  const out: (Insight & { size: number })[] = [];
  for (const t of txns) {
    if (t.amountPaise >= 0 || !t.categoryId || t.date < since || t.date > today) continue;
    const earlier = txns.filter((x) => x.categoryId === t.categoryId && x.amountPaise < 0 && x.date < t.date).map((x) => -x.amountPaise);
    if (earlier.length < 4) continue;
    const typical = median(earlier);
    const amount = -t.amountPaise;
    if (amount < 50_000 || amount < typical * 2.5) continue;
    const name = categories.find((c) => c.id === t.categoryId)?.name ?? "this category";
    out.push({ id: `unusual-${t.id}`, kind: "unusual", severity: "warning", title: `Unusually large ${name} spend`, detail: `${formatINR(amount)} at “${t.description}” on ${shortDate(t.date)}. Your typical ${name} spend is about ${formatINR(Math.round(typical))}.`, link: "/transactions", size: amount });
  }
  return out.sort((a, b) => b.size - a.size).slice(0, 2).map(({ size: _size, ...i }) => i);
}

/** The same merchant charging the same amount twice on one day, in the last 45 days. */
export function duplicateCharges({ txns, today }: InsightInput): Insight[] {
  const since = addDays(today, -45);
  const groups = new Map<string, AnalyticsTxn[]>();
  for (const t of txns) {
    if (t.amountPaise > -5_000 || t.date < since || t.date > today) continue; // ignore tiny amounts like two ₹20 chais
    const k = `${t.merchant}|${t.amountPaise}|${t.date}`;
    groups.set(k, [...(groups.get(k) ?? []), t]);
  }
  return [...groups.values()]
    .filter((g) => g.length > 1)
    .sort((a, b) => a[0]!.amountPaise - b[0]!.amountPaise)
    .slice(0, 3)
    .map((g) => ({
      id: `dup-${g[0]!.id}`, kind: "duplicate" as const, severity: "warning" as const,
      title: "Possible double charge",
      detail: `“${g[0]!.description}” charged ${formatINR(-g[0]!.amountPaise)} ${g.length === 2 ? "twice" : `${g.length} times`} on ${shortDate(g[0]!.date)}. If you only paid once, check with the merchant or your bank.`,
      link: "/transactions",
    }));
}

export function priceHikes({ subscriptions }: InsightInput): Insight[] {
  return subscriptions
    .filter((s) => s.status === "ACTIVE" && s.priceChanged && s.previousAmountPaise !== null && s.amountPaise > s.previousAmountPaise)
    .map((s) => ({
      id: `hike-${s.name}`, kind: "price-hike" as const, severity: "warning" as const,
      title: `${s.name} raised its price`,
      detail: `${formatINR(s.previousAmountPaise!)} became ${formatINR(s.amountPaise)}.`,
      link: "/subscriptions",
    }));
}

/** What is likely to be charged in the next 14 days, from recurring patterns and your tracked subscriptions. */
export function upcomingCharges({ subscriptions }: InsightInput): Insight[] {
  const soon = subscriptions.filter((s) => s.status === "ACTIVE" && s.daysUntil >= 0 && s.daysUntil <= 14).sort((a, b) => a.daysUntil - b.daysUntil);
  if (!soon.length) return [];
  const total = soon.reduce((s, x) => s + x.amountPaise, 0);
  const next = soon[0]!;
  return [{
    id: "upcoming", kind: "upcoming", severity: "info",
    title: `${formatINR(total)} likely to be charged in the next two weeks`,
    detail: `${soon.length === 1 ? "Expected" : `${soon.length} charges expected, first`}: ${next.name} (${formatINR(next.amountPaise)}) around ${shortDate(next.nextDate)}.`,
    link: "/subscriptions",
  }];
}

const DISCRETIONARY = new Set(["Food Delivery", "Food & Dining", "Chai & Snacks", "Shopping", "Clothing", "Gadgets", "Entertainment", "Gaming", "Party & Nightlife", "Personal Care"]);

export function savingTips({ txns, categories, subscriptions, today }: InsightInput): Insight[] {
  const month = monthOf(today);
  const mine = txns.filter((t) => monthOf(t.date) === month);
  const income = mine.reduce((s, t) => (t.amountPaise > 0 ? s + t.amountPaise : s), 0);
  const out: Insight[] = [];

  const flexible = categorySlices(mine, categories).find((s) => DISCRETIONARY.has(s.name) && s.amountPaise >= 100_000);
  if (flexible) {
    const save = Math.round(flexible.amountPaise * 0.2);
    out.push({ id: "tip-trim", kind: "tip", severity: "info", title: `Trim ${flexible.name} by a fifth`, detail: `You've spent ${formatINR(flexible.amountPaise)} on it this month. 20% less would keep ${formatINR(save)}, about ${formatINR(save * 12)} a year.`, link: "/budgets" });
  }
  if (income > 0) {
    const rate = Math.round(((income - expenseOf(mine)) / income) * 100);
    if (rate >= 20) out.push({ id: "tip-rate", kind: "tip", severity: "good", title: `You're keeping ${rate}% of your income`, detail: "That's above the common 20% target. Moving it into savings on payday keeps it that way." });
    else out.push({ id: "tip-rate", kind: "tip", severity: "info", title: rate < 0 ? "Spending is above income this month" : `You're keeping ${rate}% of your income`, detail: "A common target is 20%. A budget on your two biggest flexible categories is the quickest way there.", link: "/budgets" });

    const subsMonthly = subscriptions.filter((s) => s.status === "ACTIVE").reduce((s, x) => s + x.monthlyCostPaise, 0);
    const subCategories = subscriptions.filter((s) => s.status === "ACTIVE" && s.monthlyCostPaise < income * 0.15); // rent-sized bills are not "subscriptions" to trim
    const small = subCategories.reduce((s, x) => s + x.monthlyCostPaise, 0);
    if (subsMonthly > 0 && small > income * 0.05) out.push({ id: "tip-subs", kind: "tip", severity: "info", title: "Subscriptions add up", detail: `Your smaller recurring services cost ${formatINR(small)} a month, ${Math.round((small / income) * 100)}% of this month's income.`, link: "/subscriptions" });
  }
  return out;
}

function period(txns: AnalyticsTxn[], categories: CategoryName[], from: string, to: string, prevFrom: string, prevTo: string, label: string, before: string): PeriodSummary {
  const now = txns.filter((t) => t.date >= from && t.date <= to);
  const prev = txns.filter((t) => t.date >= prevFrom && t.date <= prevTo);
  const spent = expenseOf(now);
  const was = expenseOf(prev);
  const top = categorySlices(now, categories)[0];
  let text = spent === 0 ? `Nothing spent ${label}.` : `You spent ${formatINR(spent)} ${label}`;
  if (spent > 0) {
    if (was > 0) {
      const diff = Math.round(((spent - was) / was) * 100);
      text += diff === 0 ? `, the same as ${before}.` : `, ${Math.abs(diff)}% ${diff > 0 ? "more" : "less"} than ${before}.`;
    } else text += ".";
    if (top) text += ` The largest share went on ${top.name} (${formatINR(top.amountPaise)}).`;
  }
  return { from, to, expensePaise: spent, previousExpensePaise: was, text };
}

export function weeklySummary(txns: AnalyticsTxn[], categories: CategoryName[], today: string): PeriodSummary {
  return period(txns, categories, addDays(today, -6), today, addDays(today, -13), addDays(today, -7), "in the last 7 days", "the 7 days before");
}

/** Month to date against the same number of days last month, so the comparison is fair mid-month. */
export function monthlySummary(txns: AnalyticsTxn[], categories: CategoryName[], today: string): PeriodSummary {
  const month = monthOf(today);
  const last = shiftMonth(month, -1);
  const day = Math.min(Number(today.slice(8, 10)), daysInMonth(last));
  return period(txns, categories, `${month}-01`, today, `${last}-01`, `${last}-${String(day).padStart(2, "0")}`, "so far this month", "the same days last month");
}

const ORDER = { critical: 0, warning: 1, info: 2, good: 3 } as const;

export function buildInsights(input: InsightInput): InsightReport {
  const clean = { ...input, txns: withoutTransfers(input.txns, input.categories) };
  const insights = [
    ...budgetWarnings(clean),
    ...duplicateCharges(clean),
    ...unusualSpends(clean),
    ...priceHikes(clean),
    ...upcomingCharges(clean),
    ...savingTips(clean),
  ].sort((a, b) => ORDER[a.severity] - ORDER[b.severity]);
  return { today: clean.today, insights: insights.slice(0, 10), week: weeklySummary(clean.txns, clean.categories, clean.today), month: monthlySummary(clean.txns, clean.categories, clean.today) };
}
