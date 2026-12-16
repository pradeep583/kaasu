import type { IouView, PersonBalance, SplitInput } from "@fin/shared";

/** Split into `n` shares that add up exactly; leftover paise go to the first shares. */
export function splitEqually(totalPaise: number, n: number): number[] {
  const base = Math.floor(totalPaise / n);
  const extra = totalPaise - base * n;
  return Array.from({ length: n }, (_, i) => base + (i < extra ? 1 : 0));
}

export interface NewIou { counterparty: string; direction: "OWED_TO_ME" | "I_OWE"; amountPaise: number; note: string }

/**
 * Turn a shared bill into what it means for you. If you paid, each friend owes you their share.
 * If a friend paid, you owe them yours; what the others owe that friend is between them.
 */
export function splitToIous(s: SplitInput): NewIou[] {
  // You take the last share, so any leftover paise fall to your friends' shares first and the sum stays exact.
  const friendShares = s.shares ?? splitEqually(s.totalPaise, s.friends.length + 1).slice(0, s.friends.length);
  const mine = s.totalPaise - friendShares.reduce((a, b) => a + b, 0);
  if (s.paidBy === "me") {
    return s.friends.flatMap((counterparty, i) => (friendShares[i]! > 0 ? [{ counterparty, direction: "OWED_TO_ME" as const, amountPaise: friendShares[i]!, note: s.description }] : []));
  }
  return mine > 0 ? [{ counterparty: s.paidBy, direction: "I_OWE", amountPaise: mine, note: s.description }] : [];
}

/** One net figure per person across everything still open. Names match ignoring case. */
export function personBalances(items: Pick<IouView, "counterparty" | "direction" | "amountPaise" | "settledPaise">[]): PersonBalance[] {
  const by = new Map<string, PersonBalance>();
  for (const i of items) {
    const open = i.amountPaise - i.settledPaise;
    if (open <= 0) continue;
    const key = i.counterparty.toLowerCase();
    const p = by.get(key) ?? { name: i.counterparty, netPaise: 0, openCount: 0 };
    p.netPaise += i.direction === "OWED_TO_ME" ? open : -open;
    p.openCount++;
    by.set(key, p);
  }
  return [...by.values()].sort((a, b) => Math.abs(b.netPaise) - Math.abs(a.netPaise) || a.name.localeCompare(b.name));
}
