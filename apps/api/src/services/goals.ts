import type { ChallengeView, DayState, EmergencyInfo, GoalKind, GoalView, StreakView } from "@fin/shared";
import { addMonths } from "./recurring";
import { monthOf, shiftMonth, withoutTransfers, type AnalyticsTxn, type CategoryName } from "./analytics";

const DAY = 86_400_000;
export const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY);

export interface GoalRow {
  id: string; kind: string; name: string; icon: string; targetPaise: number; savedPaise: number;
  deadline: string | null; coverMonths: number | null;
}
export interface ContributionRow { goalId: string; amountPaise: number; date: string }

/** Average per month over contributions from the last 90 days. A span shorter than a month counts as one month. */
export function monthlyPace(contributions: ContributionRow[], today: string): number | null {
  const since = addDays(today, -90);
  const recent = contributions.filter((c) => c.date > since && c.date <= today);
  if (!recent.length) return null;
  const first = recent.reduce((m, c) => (c.date < m ? c.date : m), today);
  const months = Math.max(1, daysBetween(first, today) / 30);
  const pace = Math.round(recent.reduce((s, c) => s + c.amountPaise, 0) / months);
  return pace > 0 ? pace : null;
}

/** Whole months from today to the deadline, rounded up, at least one. */
export function monthsUntil(today: string, deadline: string): number {
  return Math.max(1, Math.ceil(daysBetween(today, deadline) / 30.44));
}

export function goalView(goal: GoalRow, contributions: ContributionRow[], today: string): GoalView {
  const remaining = Math.max(0, goal.targetPaise - goal.savedPaise);
  const pace = monthlyPace(contributions.filter((c) => c.goalId === goal.id), today);
  const overdue = remaining > 0 && goal.deadline !== null && goal.deadline < today;
  const months = goal.deadline && !overdue ? monthsUntil(today, goal.deadline) : 12;
  const suggested = remaining === 0 ? 0 : Math.ceil(remaining / (overdue ? 1 : months) / 100) * 100;
  // Beyond 50 years a date is noise.
  const monthsAtPace = pace && remaining ? Math.ceil(remaining / pace) : null;
  const projected = monthsAtPace !== null && monthsAtPace <= 600 ? addMonths(today, monthsAtPace) : null;

  let status: GoalView["status"] = "open";
  if (remaining === 0) status = "reached";
  else if (overdue) status = "overdue";
  else if (goal.deadline && projected) status = projected <= goal.deadline ? "on-track" : "behind";

  return {
    ...goal,
    kind: goal.kind as GoalKind,
    pct: Math.min(100, Math.floor((goal.savedPaise / goal.targetPaise) * 100)),
    remainingPaise: remaining,
    suggestedMonthlyPaise: suggested,
    pacePaise: pace,
    projectedDate: remaining ? projected : null,
    status,
  };
}

export const ESSENTIAL_CATEGORIES = new Set([
  "Rent & Housing", "Groceries", "Utilities & Bills", "Internet & Recharge", "Health", "Transport", "Fuel", "EMI & Loans", "Insurance", "Education",
]);

/** Middle value of essential spending across the last three full months that have any data. */
export function essentialMonthly(txns: AnalyticsTxn[], categories: CategoryName[], today: string): number {
  const essential = new Set(categories.filter((c) => ESSENTIAL_CATEGORIES.has(c.name)).map((c) => c.id));
  const totals: number[] = [];
  for (let i = 1; i <= 3; i++) {
    const month = shiftMonth(monthOf(today), -i);
    const inMonth = txns.filter((t) => monthOf(t.date) === month);
    if (!inMonth.length) continue;
    totals.push(inMonth.reduce((s, t) => (t.amountPaise < 0 && t.categoryId && essential.has(t.categoryId) ? s - t.amountPaise : s), 0));
  }
  if (!totals.length) return 0;
  totals.sort((a, b) => a - b);
  const mid = Math.floor(totals.length / 2);
  return totals.length % 2 ? totals[mid]! : Math.round((totals[mid - 1]! + totals[mid]!) / 2);
}

export function emergencyInfo(goals: GoalRow[], essential: number): EmergencyInfo {
  const fund = goals.find((g) => g.kind === "EMERGENCY");
  return { essentialMonthlyPaise: essential, monthsCovered: fund && essential > 0 ? Math.floor((fund.savedPaise / essential) * 10) / 10 : null };
}

/** Bills you can't skip, and money you're only moving or putting aside, don't break a no-spend day. */
const NOT_SPENDING = new Set(["Rent & Housing", "Utilities & Bills", "Internet & Recharge", "EMI & Loans", "Insurance", "Investments", "Savings", "Subscriptions", "Family Support"]);

export function spendingDays(txns: AnalyticsTxn[], categories: CategoryName[]): Set<string> {
  const skip = new Set(categories.filter((c) => NOT_SPENDING.has(c.name)).map((c) => c.id));
  const days = new Set<string>();
  for (const t of withoutTransfers(txns, categories)) {
    if (t.amountPaise < 0 && !(t.categoryId && skip.has(t.categoryId))) days.add(t.date);
  }
  return days;
}

export function streaks(txns: AnalyticsTxn[], categories: CategoryName[], today: string): StreakView {
  const past = txns.filter((t) => t.date <= today);
  if (!past.length) return { current: 0, best: 0, last30: 0, lastEntry: null };
  const first = past.reduce((m, t) => (t.date < m ? t.date : m), today);
  const lastEntry = past.reduce((m, t) => (t.date > m ? t.date : m), first);
  const spent = spendingDays(past, categories);
  const start = first > addDays(today, -364) ? first : addDays(today, -364);
  let run = 0;
  let best = 0;
  let last30 = 0;
  for (let d = start; d <= today; d = addDays(d, 1)) {
    if (spent.has(d)) run = 0;
    else {
      run++;
      if (d > addDays(today, -30)) last30++;
    }
    best = Math.max(best, run);
  }
  return { current: run, best, last30, lastEntry };
}

export function challengeView(c: { id: string; startDate: string; days: number }, txns: AnalyticsTxn[], categories: CategoryName[], today: string): ChallengeView {
  const spent = spendingDays(txns, categories);
  const days = Array.from({ length: c.days }, (_, i) => {
    const date = addDays(c.startDate, i);
    const state: DayState = date > today ? "future" : spent.has(date) ? "spent" : "clean";
    return { date, state };
  });
  const endDate = days.at(-1)!.date;
  return {
    id: c.id,
    startDate: c.startDate,
    endDate,
    days,
    cleanDays: days.filter((d) => d.state === "clean").length,
    spentDays: days.filter((d) => d.state === "spent").length,
    finished: today > endDate,
  };
}
