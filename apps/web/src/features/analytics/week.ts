import type { Category, Transaction } from "@fin/shared";

export interface WeekDay { date: string; spentPaise: number; earnedPaise: number }
export interface Week {
  days: WeekDay[];
  /** Monday up to and including today. */
  spentPaise: number;
  earnedPaise: number;
  /** The same weekdays of last week, so a Tuesday isn't compared with a whole week. */
  lastSpentPaise: number;
}

const DAY = 86_400_000;
const toMs = (date: string) => Date.parse(`${date}T00:00:00Z`);
const toDate = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** First and last date needed: Monday of last week to Sunday of this one. */
export function weekRange(today: string) {
  const monday = toMs(today) - ((new Date(toMs(today)).getUTCDay() + 6) % 7) * DAY;
  return { from: toDate(monday - 7 * DAY), monday: toDate(monday), to: toDate(monday + 6 * DAY) };
}

export function summarizeWeek(txns: Transaction[], categories: Category[], today: string): Week {
  // Moving money between your own accounts is neither spending nor earning (same rule as the monthly totals).
  const transfers = new Set(categories.filter((c) => c.name === "Transfers").map((c) => c.id));
  const real = txns.filter((t) => t.sourceType !== "GOAL" && !(t.categoryId && transfers.has(t.categoryId)));
  const { monday } = weekRange(today);
  const days: WeekDay[] = Array.from({ length: 7 }, (_, i) => ({ date: toDate(toMs(monday) + i * DAY), spentPaise: 0, earnedPaise: 0 }));
  const byDate = new Map(days.map((d) => [d.date, d]));
  const lastWeekCutoff = toDate(toMs(today) - 7 * DAY);
  let lastSpentPaise = 0;
  for (const t of real) {
    const day = byDate.get(t.date);
    if (day) {
      if (t.amountPaise < 0) day.spentPaise -= t.amountPaise;
      else day.earnedPaise += t.amountPaise;
    } else if (t.date < monday && t.date <= lastWeekCutoff && t.amountPaise < 0) lastSpentPaise -= t.amountPaise;
  }
  const soFar = days.filter((d) => d.date <= today);
  return {
    days,
    spentPaise: soFar.reduce((s, d) => s + d.spentPaise, 0),
    earnedPaise: soFar.reduce((s, d) => s + d.earnedPaise, 0),
    lastSpentPaise,
  };
}

/** "12% less than last week", in words anyone can read. */
export function compareWords(spent: number, last: number): string {
  if (last === 0) return spent === 0 ? "No spending this week or last week" : "Nothing was spent by this day last week";
  const pct = Math.round((Math.abs(spent - last) / last) * 100);
  if (pct === 0) return "About the same as last week";
  if (spent > last && pct >= 200) return `${Math.round(spent / last)} times as much as last week`;
  return `${pct}% ${spent < last ? "less" : "more"} than last week`;
}
