import type { IouView, SubscriptionItem } from "@fin/shared";

export interface Scheduled {
  id: number;
  title: string;
  body: string;
  /** When Android should show it. */
  at: Date;
}

/** A stable positive 31-bit number, which is what Android uses to tell notifications apart. */
function numberFor(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (Math.imul(h, 31) + text.charCodeAt(i)) | 0;
  return (h >>> 1) || 1;
}

const nineAm = (day: string, daysEarlier = 0) => {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y!, m! - 1, d! - daysEarlier, 9, 0, 0);
};

/**
 * What to hand to Android so reminders arrive even when the app is closed. Amounts are left out on purpose:
 * notifications show on the lock screen.
 */
export function upcomingNotifications(subs: SubscriptionItem[], ious: IouView[], now: Date): Scheduled[] {
  const bills = subs
    .filter((s) => s.status === "ACTIVE" && s.reminderDays !== null && s.reminderDays !== undefined)
    .map((s) => ({
      id: numberFor(`sub-${s.id ?? s.name}-${s.nextDate}`),
      title: `${s.name} is coming up`,
      body: s.reminderDays === 0 ? "Due today." : `Due in ${s.reminderDays} ${s.reminderDays === 1 ? "day" : "days"}.`,
      at: nineAm(s.nextDate, s.reminderDays!),
    }));
  const debts = ious
    .filter((i) => i.dueDate && i.amountPaise > i.settledPaise)
    .map((i) => ({
      id: numberFor(`iou-${i.id}-${i.dueDate}`),
      title: i.direction === "I_OWE" ? `Pay ${i.counterparty} back today` : `${i.counterparty} is due to pay you today`,
      body: "Open Kaasu to see the details.",
      at: nineAm(i.dueDate!.slice(0, 10)),
    }));
  return [...bills, ...debts].filter((n) => n.at > now).sort((a, b) => a.at.getTime() - b.at.getTime()).slice(0, 40);
}
