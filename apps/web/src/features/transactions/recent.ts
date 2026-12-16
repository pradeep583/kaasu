import type { Transaction } from "@fin/shared";

/** The things you've paid for (or been paid) lately, one of each, so a regular one can be added in a tap. */
export function recentPicks(items: Transaction[], type: "DEBIT" | "CREDIT", limit = 6): Transaction[] {
  const seen = new Set<string>();
  const picks: Transaction[] = [];
  for (const t of items) {
    // "BIGBASKET 11" and "BIGBASKET 12" are the same shop.
    const key = t.description.toLowerCase().replace(/[\d#/_-]+/g, " ").replace(/\s+/g, " ").trim();
    if ((t.amountPaise < 0) !== (type === "DEBIT") || seen.has(key)) continue;
    seen.add(key);
    picks.push(t);
    if (picks.length === limit) break;
  }
  return picks;
}
