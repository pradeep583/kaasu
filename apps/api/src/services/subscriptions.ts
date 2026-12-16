import {
  CADENCE_PER_YEAR,
  SERVICE_CATALOG,
  SERVICE_GROUP_LABELS,
  formatINR,
  matchService,
  subscriptionCosts,
  type CadenceValue,
  type CancelSuggestion,
  type PaymentMethod,
  type ServiceGroup,
  type SubscriptionCandidate,
  type SubscriptionItem,
  type SubscriptionOverview,
  type SubscriptionStatus,
} from "@fin/shared";
import { addMonths } from "./recurring";

const DAY = 86_400_000;
const ms = (d: string) => Date.parse(`${d}T00:00:00Z`);
const ymd = (n: number) => new Date(n).toISOString().slice(0, 10);

export const daysBetween = (from: string, to: string) => Math.round((ms(to) - ms(from)) / DAY);

/** Move a date by whole billing cycles. Negative `n` goes back. Month-based cycles clamp to month end (31 Jan + 1 month = 28/29 Feb). */
export function addCycle(date: string, cadence: CadenceValue, n = 1): string {
  if (cadence === "DAILY") return ymd(ms(date) + n * DAY);
  if (cadence === "WEEKLY") return ymd(ms(date) + 7 * n * DAY);
  if (cadence === "MONTHLY") return addMonths(date, n);
  if (cadence === "QUARTERLY") return addMonths(date, 3 * n);
  if (cadence === "HALF_YEARLY") return addMonths(date, 6 * n);
  return addMonths(date, 12 * n);
}

/**
 * The next charge on or after today. A due date in the past means the charge happened, so an
 * active subscription rolls forward until it is upcoming. Paused and cancelled ones keep their date.
 */
export function rollForward(next: string, cadence: CadenceValue, today: string): string {
  let d = next;
  // Bounded loop: at most ~10 years of daily cycles, so a corrupt date cannot hang the request.
  for (let i = 0; i < 4000 && d < today; i++) d = addCycle(d, cadence);
  return d;
}

export interface SubscriptionRow {
  id: string;
  merchant: string;
  cadence: string;
  amountPaise: number;
  previousAmountPaise: number | null;
  nextDate: string; // YYYY-MM-DD
  status: string;
  source: string;
  method: PaymentMethod | null;
  categoryId: string | null;
  reminderDays: number | null;
  notes: string | null;
  logoKey: string | null;
  domain: string | null;
  accountId?: string | null;
}

export function rowToItem(r: SubscriptionRow, today: string): SubscriptionItem {
  const cadence = r.cadence as CadenceValue;
  const status = (["ACTIVE", "PAUSED", "CANCELLED"].includes(r.status) ? r.status : "ACTIVE") as SubscriptionStatus;
  const nextDate = status === "ACTIVE" ? rollForward(r.nextDate, cadence, today) : r.nextDate;
  const costs = subscriptionCosts(r.amountPaise, cadence);
  return {
    accountId: r.accountId ?? null,
    id: r.id,
    name: r.merchant,
    amountPaise: r.amountPaise,
    cadence,
    nextDate,
    status,
    source: "MANUAL",
    method: r.method,
    categoryId: r.categoryId,
    reminderDays: r.reminderDays,
    notes: r.notes,
    logoKey: r.logoKey,
    domain: r.domain,
    monthlyCostPaise: costs.monthlyPaise,
    annualCostPaise: costs.annualPaise,
    daysUntil: daysBetween(today, nextDate),
    priceChanged: r.previousAmountPaise !== null && r.previousAmountPaise !== r.amountPaise,
    previousAmountPaise: r.previousAmountPaise,
  };
}

const titleCase = (s: string) => s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");

/** Words that identify a subscription inside free text: its own name plus its catalog name and aliases. */
function terms(name: string, logoKey: string | null): string[] {
  const svc = (logoKey && SERVICE_CATALOG.find((s) => s.key === logoKey)) || matchService(name);
  const all = [name, ...(svc ? [svc.name, svc.key, ...(svc.aliases ?? [])] : [])];
  return [...new Set(all.map(squash).filter((t) => t.length >= 4))];
}

export function nameMatches(text: string, name: string, logoKey: string | null): boolean {
  const hay = squash(text);
  return terms(name, logoKey).some((t) => hay.includes(t));
}

export function detectedToItem(c: SubscriptionCandidate, today: string): SubscriptionItem {
  const svc = matchService(c.merchant);
  return {
    id: null,
    name: svc ? svc.name : titleCase(c.merchant),
    amountPaise: c.amountPaise,
    cadence: c.cadence,
    nextDate: rollForward(c.nextDate, c.cadence, today),
    status: "ACTIVE",
    source: "DETECTED",
    method: null,
    categoryId: null,
    reminderDays: null,
    notes: null,
    logoKey: svc?.key ?? null,
    domain: svc?.domain ?? null,
    monthlyCostPaise: c.monthlyCostPaise,
    annualCostPaise: c.annualCostPaise,
    daysUntil: daysBetween(today, rollForward(c.nextDate, c.cadence, today)),
    priceChanged: c.priceChanged,
    previousAmountPaise: c.previousAmountPaise,
  };
}

/** Detected subscriptions you already track are not listed twice. */
export function mergeItems(tracked: SubscriptionItem[], detected: SubscriptionItem[]): SubscriptionItem[] {
  const fresh = detected.filter((d) => !tracked.some((t) => nameMatches(d.name, t.name, t.logoKey) || nameMatches(t.name, d.name, d.logoKey)));
  return [...tracked, ...fresh].sort((a, b) => a.daysUntil - b.daysUntil || a.name.localeCompare(b.name));
}

export function summarize(items: SubscriptionItem[]) {
  const active = items.filter((i) => i.status === "ACTIVE");
  return {
    activeCount: active.length,
    pausedCount: items.filter((i) => i.status === "PAUSED").length,
    monthlyPaise: active.reduce((s, i) => s + i.monthlyCostPaise, 0),
    annualPaise: active.reduce((s, i) => s + i.annualCostPaise, 0),
  };
}

/** Services where paying for two at once is usually waste. Phone plans, productivity and learning apps are not. */
const OVERLAP_GROUPS: ServiceGroup[] = ["video", "music", "ai", "cloud", "gaming", "food"];

export interface SuggestContext {
  /** Latest date of a transaction that looks like this subscription, or null if none was found. */
  lastChargeFor: (item: SubscriptionItem) => string | null;
  /** Latest transaction date across all imported accounts. null when nothing is imported. */
  dataThrough: string | null;
}

export function suggestCancellations(items: SubscriptionItem[], ctx: SuggestContext): CancelSuggestion[] {
  const out: CancelSuggestion[] = [];
  const active = items.filter((i) => i.status === "ACTIVE");

  // 1. Overlap: two or more active services in the same group.
  const byGroup = new Map<ServiceGroup, SubscriptionItem[]>();
  for (const i of active) {
    const svc = (i.logoKey && SERVICE_CATALOG.find((s) => s.key === i.logoKey)) || matchService(i.name);
    if (!svc || !OVERLAP_GROUPS.includes(svc.group)) continue;
    byGroup.set(svc.group, [...(byGroup.get(svc.group) ?? []), i]);
  }
  for (const [group, list] of byGroup) {
    if (list.length < 2) continue;
    const costliest = [...list].sort((a, b) => b.annualCostPaise - a.annualCostPaise)[0]!;
    out.push({
      kind: "overlap",
      title: `${list.length} ${SERVICE_GROUP_LABELS[group]}`,
      detail: `You pay for ${list.map((l) => l.name).join(", ")}. Dropping the costliest, ${costliest.name}, saves ${formatINR(costliest.annualCostPaise)} a year.`,
      names: list.map((l) => l.name),
      savesAnnualPaise: costliest.annualCostPaise,
    });
  }

  // 2. Price rises seen in your statements.
  for (const i of active) {
    if (!i.priceChanged || !i.previousAmountPaise) continue;
    out.push({
      kind: "price-hike",
      title: `${i.name} got more expensive`,
      detail: `It went from ${formatINR(i.previousAmountPaise)} to ${formatINR(i.amountPaise)}. Check whether a cheaper plan fits, or whether you still use it.`,
      names: [i.name],
      savesAnnualPaise: i.annualCostPaise,
    });
  }

  // 3. Tracked but never charging in your imported statements. A hint, not proof: it may be paid from an account you have not imported.
  if (ctx.dataThrough) {
    for (const i of active) {
      if (i.source !== "MANUAL") continue;
      const last = ctx.lastChargeFor(i);
      const cutoff = addCycle(ctx.dataThrough, i.cadence, -2);
      if (last !== null && last >= cutoff) continue;
      out.push({
        kind: "not-seen",
        title: `No recent charge for ${i.name}`,
        detail: last
          ? `The last matching charge in your statements was on ${last}. If you still pay for it, it may come from an account you have not imported. If not, it may be safe to remove.`
          : `No matching charge appears in your imported statements. If you still pay for it, it may come from an account you have not imported. If not, it may be safe to remove.`,
        names: [i.name],
        savesAnnualPaise: i.annualCostPaise,
      });
    }
  }

  return out.sort((a, b) => b.savesAnnualPaise - a.savesAnnualPaise);
}

export function buildOverview(
  tracked: SubscriptionItem[],
  detected: SubscriptionItem[],
  ctx: SuggestContext,
  today: string,
): SubscriptionOverview {
  const items = mergeItems(tracked, detected);
  return { today, items, totals: summarize(items), suggestions: suggestCancellations(items, ctx) };
}

export { CADENCE_PER_YEAR };
