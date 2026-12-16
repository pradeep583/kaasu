import type { NetWorthSummary } from "@fin/shared";

interface AccountLike { id: string; name: string; type: string; openingBalancePaise: number }
interface TxnLike { accountId: string; date: Date; amountPaise: number }

const monthKey = (d: Date) => d.toISOString().slice(0, 7);

/** The `count` month keys (YYYY-MM) ending at `end`, oldest first. */
export function monthsEndingAt(end: string, count: number): string[] {
  const [y, m] = end.split("-").map(Number);
  const out: string[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(y, m - 1 - i, 1));
    out.push(d.toISOString().slice(0, 7));
  }
  return out;
}

/**
 * Net worth = every account balance (opening balance + all transactions) + holdings.
 * A negative account balance (card dues, overdraft) counts as a liability.
 * History covers account balances only: holdings have no price history, so they are not
 * back-filled and the chart says so.
 */
export function buildNetWorth(accounts: AccountLike[], txns: TxnLike[], holdingsPaise: number, now: Date, historyMonths = 12): NetWorthSummary {
  const balance = new Map(accounts.map((a) => [a.id, a.openingBalancePaise]));
  const monthDelta = new Map<string, number>(); // YYYY-MM -> sum of all account movement
  for (const t of txns) {
    if (!balance.has(t.accountId)) continue;
    balance.set(t.accountId, balance.get(t.accountId)! + t.amountPaise);
    const k = monthKey(t.date);
    monthDelta.set(k, (monthDelta.get(k) ?? 0) + t.amountPaise);
  }

  const rows = accounts.map((a) => ({ id: a.id, name: a.name, type: a.type, balancePaise: balance.get(a.id) ?? 0 }));
  const cashAssets = rows.reduce((s, r) => s + Math.max(r.balancePaise, 0), 0);
  const liabilitiesPaise = rows.reduce((s, r) => s + Math.max(-r.balancePaise, 0), 0);
  const assetsPaise = cashAssets + holdingsPaise;

  const months = monthsEndingAt(monthKey(now), historyMonths);
  const opening = accounts.reduce((s, a) => s + a.openingBalancePaise, 0);
  const before = [...monthDelta].filter(([k]) => k < months[0]).reduce((s, [, v]) => s + v, 0);
  let running = opening + before;
  const history = months.map((month) => {
    running += monthDelta.get(month) ?? 0;
    return { month, balancePaise: running };
  });

  const previous = history.length >= 2 ? history[history.length - 2].balancePaise : null;
  const current = history[history.length - 1]?.balancePaise ?? 0;
  return {
    netWorthPaise: assetsPaise - liabilitiesPaise,
    assetsPaise,
    liabilitiesPaise,
    investmentsPaise: holdingsPaise,
    accounts: rows,
    history,
    accountChangePaise: previous === null ? null : current - previous,
  };
}
