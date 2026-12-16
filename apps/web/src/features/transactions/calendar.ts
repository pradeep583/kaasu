import { amountsHidden, type Transaction } from "@fin/shared";

export interface DaySummary { items: Transaction[]; inPaise: number; outPaise: number; netPaise: number }

const pad = (n: number) => String(n).padStart(2, "0");

/** The cells of a month grid, weeks starting Monday: `null` for the blanks before the 1st, then each date. */
export function monthCells(month: string): (string | null)[] {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const blanks = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return [...Array<null>(blanks).fill(null), ...Array.from({ length: days }, (_, i) => `${month}-${pad(i + 1)}`)];
}

export function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const d = new Date(Date.UTC(y, m - 1 + by, 1));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`;
}

export function summarizeDays(items: Transaction[]): Map<string, DaySummary> {
  const days = new Map<string, DaySummary>();
  for (const t of items) {
    const d = days.get(t.date) ?? { items: [], inPaise: 0, outPaise: 0, netPaise: 0 };
    d.items.push(t);
    days.set(t.date, d);
    if (t.sourceType === "GOAL") continue; // moved into or out of a goal: neither earned nor spent
    if (t.amountPaise < 0) d.outPaise -= t.amountPaise;
    else d.inPaise += t.amountPaise;
    d.netPaise += t.amountPaise;
  }
  return days;
}

/** An amount short enough for a calendar square: "−450", "+90k", "−1.2L". Empty when amounts are hidden. */
export function compactAmount(paise: number): string {
  if (amountsHidden()) return "";
  const r = Math.abs(paise) / 100;
  const short = (n: number, unit: string) => `${n < 10 ? Math.round(n * 10) / 10 : Math.round(n)}${unit}`;
  const text = r < 999.5 ? String(Math.round(r)) : r < 99_950 ? short(r / 1000, "k") : r < 9_995_000 ? short(r / 100_000, "L") : short(r / 10_000_000, "Cr");
  return `${paise < 0 ? "−" : paise > 0 ? "+" : ""}${text}`;
}
