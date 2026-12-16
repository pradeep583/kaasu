import { amountsHidden, type CategorySlice } from "@fin/shared";

export const SLOTS = 5;

export interface DonutPart { key: string; categoryId: string | null; name: string; amountPaise: number; pct: number; color: string }

/**
 * Up to five named categories, the rest folded into "Everything else".
 * Color follows the category, not its rank this month: your five biggest categories of all time keep a fixed
 * color; any other category that makes this month's top five borrows a color nobody else is using.
 */
export function donutParts(slices: CategorySlice[], colorOrder: string[]): DonutPart[] {
  const named = slices.filter((s) => s.categoryId !== null).slice(0, SLOTS);
  const slot = new Map<string, number>();
  for (const s of named) {
    const i = colorOrder.indexOf(s.categoryId!);
    if (i >= 0 && i < SLOTS) slot.set(s.categoryId!, i);
  }
  const used = new Set(slot.values());
  let free = 0;
  for (const s of named) {
    if (slot.has(s.categoryId!)) continue;
    while (used.has(free)) free++;
    slot.set(s.categoryId!, free);
    used.add(free);
  }
  const parts: DonutPart[] = named.map((s) => ({ ...s, key: s.categoryId!, color: `var(--viz-${slot.get(s.categoryId!)! + 1})` }));
  const shown = new Set(named);
  const rest = slices.filter((s) => !shown.has(s));
  if (rest.length) {
    const only = rest.length === 1 ? rest[0]! : null;
    parts.push({
      key: "rest",
      categoryId: null,
      name: only ? only.name : "Everything else",
      amountPaise: rest.reduce((s, x) => s + x.amountPaise, 0),
      pct: rest.reduce((s, x) => s + x.pct, 0),
      color: "var(--viz-rest)",
    });
  }
  return parts;
}

/** Round axis ticks covering min..max, always including zero. */
export function niceTicks(min: number, max: number, count = 4): number[] {
  const lo = Math.min(0, min);
  const hi = Math.max(0, max);
  if (lo === hi) return [0];
  const raw = (hi - lo) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw)!;
  const ticks: number[] = [];
  for (let v = Math.floor(lo / step) * step; v < hi + step; v += step) ticks.push(Math.round(v));
  return ticks;
}

/** Paise as a short rupee label for axes: ₹500, ₹25k, ₹1.5L, ₹2Cr. */
export function compactINR(paise: number): string {
  if (amountsHidden()) return "₹••";
  const r = Math.abs(paise) / 100;
  const sign = paise < 0 ? "−" : "";
  const f = (n: number) => String(Math.round(n * 10) / 10);
  if (r >= 1e7) return `${sign}₹${f(r / 1e7)}Cr`;
  if (r >= 1e5) return `${sign}₹${f(r / 1e5)}L`;
  if (r >= 1e3) return `${sign}₹${f(r / 1e3)}k`;
  return `${sign}₹${f(r)}`;
}

export const shortMonth = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString("en-IN", { month: "short", timeZone: "UTC" });
export const longMonth = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
export const signedINR = (paise: number, format: (n: number) => string) => (paise < 0 ? "−" : "") + format(Math.abs(paise));
