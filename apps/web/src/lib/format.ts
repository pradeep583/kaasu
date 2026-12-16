/** "SPOTIFY INDIA" -> "Spotify India" */
export const titleCase = (s: string) => s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());

/** "1,499.50" or "₹499" -> paise, or null when it is not a valid rupee amount (max 2 decimals, above zero). */
export function parseRupees(input: string): number | null {
  const s = input.replace(/[₹,\s]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const paise = Math.round(Number(s) * 100);
  return paise > 0 && Number.isSafeInteger(paise) ? paise : null;
}

/** Paise -> text for an amount field: 49950 -> "499.50", 50000 -> "500". */
export function paiseToField(paise: number): string {
  const r = paise / 100;
  return Number.isInteger(r) ? String(r) : r.toFixed(2);
}

/** Today as YYYY-MM-DD in the user's own timezone (toISOString would give UTC and be a day off in India before 5:30am). */
export function localToday(now: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

/** The app's one way of writing a date: "15 Dec", with the year only when it isn't this one: "15 Dec 2025". */
export function formatDate(date: string, today: string = localToday()): string {
  const sameYear = date.slice(0, 4) === today.slice(0, 4);
  return new Date(`${date.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", ...(sameYear ? {} : { year: "numeric" }), timeZone: "UTC" });
}
