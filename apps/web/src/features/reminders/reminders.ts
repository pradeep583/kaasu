import { formatINR, type IouView, type SubscriptionItem } from "@fin/shared";

export interface Reminder {
  /** Includes the due date, so next month's bill is a new reminder. */
  id: string;
  title: string;
  detail: string;
  daysUntil: number;
  link: string;
}

const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

export const when = (days: number) => (days < 0 ? `${-days} ${days === -1 ? "day" : "days"} overdue` : days === 0 ? "due today" : days === 1 ? "due tomorrow" : `due in ${days} days`);

/** Subscriptions you asked to be reminded about, and money owed either way that is due within three days or late. */
export function dueReminders(subs: SubscriptionItem[], ious: IouView[], today: string): Reminder[] {
  const bills = subs
    .filter((s) => s.status === "ACTIVE" && s.reminderDays !== null && s.reminderDays !== undefined && s.daysUntil >= 0 && s.daysUntil <= s.reminderDays)
    .map((s) => ({ id: `sub-${s.id ?? s.name}-${s.nextDate}`, title: `${s.name} ${when(s.daysUntil)}`, detail: formatINR(s.amountPaise), daysUntil: s.daysUntil, link: "/subscriptions" }));

  const debts = ious.flatMap((i) => {
    const open = i.amountPaise - i.settledPaise;
    if (open <= 0 || !i.dueDate) return [];
    const days = daysBetween(today, i.dueDate);
    if (days > 3) return [];
    const who = i.direction === "I_OWE" ? `You owe ${i.counterparty}` : `${i.counterparty} owes you`;
    return [{ id: `iou-${i.id}-${i.dueDate}`, title: `${who}, ${when(days)}`, detail: formatINR(open), daysUntil: days, link: "/goals?tab=friends" }];
  });

  return [...bills, ...debts].sort((a, b) => a.daysUntil - b.daysUntil);
}
