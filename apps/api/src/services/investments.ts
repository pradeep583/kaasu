import type { AssetClass, InvestmentSummary } from "@fin/shared";

interface HoldingLike {
  assetClass: string;
  investedPaise: number;
  currentValuePaise: number;
}

/** Totals, gain and allocation. Percentages are whole numbers that always add up to 100. */
export function summarizeHoldings(holdings: HoldingLike[]): InvestmentSummary {
  const investedPaise = holdings.reduce((s, h) => s + h.investedPaise, 0);
  const currentValuePaise = holdings.reduce((s, h) => s + h.currentValuePaise, 0);
  const gainPaise = currentValuePaise - investedPaise;

  const byClass = new Map<string, number>();
  for (const h of holdings) byClass.set(h.assetClass, (byClass.get(h.assetClass) ?? 0) + h.currentValuePaise);
  const rows = [...byClass].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);

  // Largest-remainder rounding so the slices sum to exactly 100.
  const raw = rows.map(([, v]) => (currentValuePaise ? (v / currentValuePaise) * 100 : 0));
  const pcts = raw.map(Math.floor);
  let left = rows.length ? 100 - pcts.reduce((a, b) => a + b, 0) : 0;
  raw
    .map((r, i) => ({ i, frac: r - Math.floor(r) }))
    .sort((a, b) => b.frac - a.frac)
    .forEach(({ i }) => {
      if (left > 0) { pcts[i] += 1; left -= 1; }
    });

  return {
    investedPaise,
    currentValuePaise,
    gainPaise,
    gainPct: investedPaise > 0 ? Math.round((gainPaise / investedPaise) * 1000) / 10 : null,
    allocation: rows.map(([assetClass, valuePaise], i) => ({ assetClass: assetClass as AssetClass, valuePaise, pct: pcts[i] })),
  };
}
