import type { Transaction } from "@fin/shared";

export interface DayGroup { date: string; items: Transaction[]; netPaise: number }

/** Consecutive transactions on the same date, in the order given. */
export function groupByDay(items: Transaction[]): DayGroup[] {
  const groups: DayGroup[] = [];
  for (const t of items) {
    const last = groups[groups.length - 1];
    if (last && last.date === t.date) {
      last.items.push(t);
      last.netPaise += counted(t);
    } else groups.push({ date: t.date, items: [t], netPaise: counted(t) });
  }
  return groups;
}

const dayMs = (d: string) => Date.parse(`${d}T00:00:00Z`);

/** "Today", "Yesterday", "Mon, 7 Dec", or "Mon, 7 Dec 2025" for another year. */
export function dayLabel(date: string, today: string): string {
  const diff = Math.round((dayMs(today) - dayMs(date)) / 86_400_000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Yesterday";
  const d = new Date(`${date}T00:00:00Z`);
  const sameYear = date.slice(0, 4) === today.slice(0, 4);
  return d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", ...(sameYear ? {} : { year: "numeric" }), timeZone: "UTC" });
}

/** "21:30" from an ISO timestamp stored as wall-clock time, or null. */
export const timeOf = (occurredAt: string | null) => (occurredAt ? occurredAt.slice(11, 16) : null);

/** Money moved into or out of a goal is neither earned nor spent. */
function counted(t: Transaction) {
  return t.sourceType === "GOAL" ? 0 : t.amountPaise;
}
