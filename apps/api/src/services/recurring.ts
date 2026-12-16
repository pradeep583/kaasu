import type { SubscriptionCandidate } from "@fin/shared";

export interface TxnLike {
  date: string; // YYYY-MM-DD
  merchant: string;
  amountPaise: number; // negative = out
}

const DAY = 86_400_000;
const toMs = (d: string) => Date.parse(`${d}T00:00:00Z`);
const toYMD = (ms: number) => new Date(ms).toISOString().slice(0, 10);

function median(nums: number[]): number {
  const s = [...nums].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export function addMonths(d: string, months: number): string {
  const dt = new Date(`${d}T00:00:00Z`);
  const day = dt.getUTCDate();
  dt.setUTCDate(1);
  dt.setUTCMonth(dt.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 0)).getUTCDate();
  dt.setUTCDate(Math.min(day, lastDay));
  return toYMD(dt.getTime());
}

function cadenceOf(gapDays: number): SubscriptionCandidate["cadence"] | null {
  if (gapDays >= 6 && gapDays <= 8) return "WEEKLY";
  if (gapDays >= 26 && gapDays <= 35) return "MONTHLY";
  if (gapDays >= 350 && gapDays <= 380) return "YEARLY";
  return null;
}

function nextAfter(last: string, cadence: SubscriptionCandidate["cadence"]): string {
  if (cadence === "WEEKLY") return toYMD(toMs(last) + 7 * DAY);
  if (cadence === "MONTHLY") return addMonths(last, 1);
  return addMonths(last, 12);
}

/**
 * Find recurring outflows. A merchant qualifies when its charges repeat at a steady
 * weekly/monthly/yearly gap with similar amounts, and it has not lapsed (the next expected
 * charge is not more than one period overdue).
 */
export function detectSubscriptions(txns: TxnLike[], today: string = toYMD(Date.now())): SubscriptionCandidate[] {
  const byMerchant = new Map<string, TxnLike[]>();
  for (const t of txns) {
    if (t.amountPaise >= 0) continue;
    const list = byMerchant.get(t.merchant) ?? [];
    list.push(t);
    byMerchant.set(t.merchant, list);
  }

  const out: SubscriptionCandidate[] = [];
  for (const [merchant, list] of byMerchant) {
    const sorted = [...list].sort((a, b) => a.date.localeCompare(b.date));
    const minCount = 2;
    if (sorted.length < minCount) continue;

    const gaps: number[] = [];
    for (let i = 1; i < sorted.length; i++) gaps.push((toMs(sorted[i].date) - toMs(sorted[i - 1].date)) / DAY);
    const cadence = cadenceOf(median(gaps));
    if (!cadence) continue;
    if (cadence === "WEEKLY" && sorted.length < 3) continue;

    const amounts = sorted.map((t) => Math.abs(t.amountPaise));
    const latest = amounts[amounts.length - 1];
    const previous = amounts.length > 1 ? amounts[amounts.length - 2] : null;
    // A real subscription charges the same amount each time, with at most one price change.
    // Variable spending (groceries, food delivery, taxis) changes almost every period and is skipped.
    let steps = 0;
    for (let i = 1; i < amounts.length; i++) {
      if (Math.abs(amounts[i] - amounts[i - 1]) > amounts[i - 1] * 0.02) steps++;
    }
    if (steps > 1) continue;
    if (steps === 1 && amounts.length < 3) continue; // two different amounts is not enough evidence
    const priceChanged = previous !== null && Math.abs(latest - previous) > previous * 0.02;

    const lastDate = sorted[sorted.length - 1].date;
    const nextDate = nextAfter(lastDate, cadence);
    const periodDays = cadence === "WEEKLY" ? 7 : cadence === "MONTHLY" ? 31 : 366;
    if (toMs(today) - toMs(nextDate) > periodDays * DAY) continue; // lapsed

    const monthly = cadence === "WEEKLY" ? Math.round((latest * 52) / 12) : cadence === "MONTHLY" ? latest : Math.round(latest / 12);
    out.push({
      merchant,
      cadence,
      amountPaise: latest,
      lastDate,
      nextDate,
      occurrences: sorted.length,
      priceChanged,
      previousAmountPaise: priceChanged ? previous : null,
      monthlyCostPaise: monthly,
      annualCostPaise: monthly * 12,
    });
  }
  return out.sort((a, b) => b.monthlyCostPaise - a.monthlyCostPaise);
}
