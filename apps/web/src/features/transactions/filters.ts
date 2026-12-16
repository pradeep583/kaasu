import { parseRupees } from "../../lib/format";

export type RangeKey = "month" | "last30" | "year" | "all" | "custom";
export type SortKey = "date_desc" | "date_asc" | "spend_desc" | "income_desc";

export interface Filters {
  q: string;
  range: RangeKey;
  month: string; // YYYY-MM, used when range is "month"
  from: string;
  to: string;
  categoryId: string; // "" = any, "none" = uncategorized
  tag: string; // "" = any
  type: "" | "DEBIT" | "CREDIT";
  method: "" | "UPI" | "CARD" | "CASH" | "BANK";
  min: string; // rupees as typed
  max: string;
  accountId: string;
  needsReview: boolean;
  sort: SortKey;
}

export const defaultFilters = (month: string): Filters => ({
  q: "", range: "month", month, from: "", to: "", categoryId: "", tag: "", type: "", method: "", min: "", max: "", accountId: "", needsReview: false, sort: "date_desc",
});

const p = (n: number) => String(n).padStart(2, "0");
const ymd = (d: Date) => `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;

/** Query string for GET /transactions. A text search looks through all time, so the date range is dropped while it is active. */
export function buildQuery(f: Filters, now: Date = new Date()): URLSearchParams {
  const q = new URLSearchParams();
  const text = f.q.trim();
  if (text) q.set("q", text);
  else if (f.range === "month" && f.month) q.set("month", f.month);
  else if (f.range === "last30") q.set("from", ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29)));
  else if (f.range === "year") q.set("from", `${now.getFullYear()}-01-01`);
  else if (f.range === "custom") {
    if (f.from) q.set("from", f.from);
    if (f.to) q.set("to", f.to);
  }
  if (f.categoryId) q.set("categoryId", f.categoryId);
  if (f.tag) q.set("tag", f.tag);
  if (f.type) q.set("type", f.type);
  if (f.method) q.set("method", f.method);
  const min = parseRupees(f.min);
  const max = parseRupees(f.max);
  if (min !== null) q.set("min", String(min));
  if (max !== null) q.set("max", String(max));
  if (f.accountId) q.set("accountId", f.accountId);
  if (f.needsReview) q.set("needsReview", "true");
  if (f.sort !== "date_desc") q.set("sort", f.sort);
  return q;
}

/** How many filters beyond search and date range are on, for the badge on the Filters button. */
export function activeFilterCount(f: Filters): number {
  return [f.categoryId, f.tag, f.type, f.method, f.min, f.max, f.accountId, f.needsReview ? "x" : "", f.sort !== "date_desc" ? "x" : ""].filter(Boolean).length;
}
