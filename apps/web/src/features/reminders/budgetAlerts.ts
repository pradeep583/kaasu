import type { AnalyticsSummary, BudgetRow, Category, OverallBudget } from "@fin/shared";
import { api } from "../../lib/api";
import { deliver } from "./deliver";

export interface Watched { key: string; name: string; spentPaise: number; limitPaise: number }
export interface Fired { month: string; ids: string[] }
export interface Alert { key: string; name: string; level: 80 | 100 }

const STORE = "ledgerly.budget-alerts";

/** Which thresholds have been newly crossed. Each one is reported once per budget per month. */
export function crossed(budgets: Watched[], month: string, before: Fired | null): { alerts: Alert[]; fired: Fired } {
  const keys = new Set(budgets.map((b) => b.key));
  // A new month starts clean, and a budget that was removed is forgotten.
  const ids = new Set(before?.month === month ? before.ids.filter((id) => keys.has(id.slice(0, id.lastIndexOf(":")))) : []);
  const alerts: Alert[] = [];
  for (const b of budgets) {
    if (b.limitPaise <= 0) continue;
    const level = b.spentPaise >= b.limitPaise ? 100 : b.spentPaise >= b.limitPaise * 0.8 ? 80 : 0;
    if (!level || ids.has(`${b.key}:${level}`)) continue;
    // Jumping straight past both says it once.
    ids.add(`${b.key}:80`);
    if (level === 100) ids.add(`${b.key}:100`);
    alerts.push({ key: b.key, name: b.name, level });
  }
  return { alerts, fired: { month, ids: [...ids] } };
}

let running: Promise<void> = Promise.resolve();

/** Call only when notifications are switched on and permitted. */
export function runBudgetAlerts(today: string): Promise<void> {
  running = running.catch(() => {}).then(() => check(today));
  return running;
}

async function check(today: string) {
  const month = today.slice(0, 7);
  const [budgets, overall, summary, categories] = await Promise.all([
    api<BudgetRow[]>(`/budgets?month=${month}`),
    api<OverallBudget>("/overall-budget"),
    api<AnalyticsSummary>(`/analytics/summary?month=${month}&today=${today}`),
    api<Category[]>("/categories"),
  ]);
  const watched: Watched[] = budgets.map((b) => ({ key: b.categoryId, name: `${categories.find((c) => c.id === b.categoryId)?.name ?? "Category"} budget`, spentPaise: b.spentPaise, limitPaise: b.limitPaise }));
  if (overall.limitPaise) watched.push({ key: "overall", name: "Monthly budget", spentPaise: summary.expensePaise, limitPaise: overall.limitPaise });

  let before: Fired | null = null;
  try {
    before = JSON.parse(localStorage.getItem(STORE) ?? "null");
  } catch {
    /* start fresh */
  }
  const { alerts, fired } = crossed(watched, month, before);
  localStorage.setItem(STORE, JSON.stringify(fired));
  // No amounts: notifications show on the lock screen.
  for (const a of alerts) await deliver(a.level === 100 ? `${a.name} is used up` : `${a.name} is 80% used`, "Open Kaasu to see the details.", `budget-${a.key}`);
}
