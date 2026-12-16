import { describe, expect, it } from "vitest";
import type { IouView, SubscriptionItem } from "@fin/shared";
import { upcomingNotifications } from "./schedule";

const sub = (over: Partial<SubscriptionItem>) => ({ id: "s1", name: "Netflix", status: "ACTIVE", reminderDays: 3, nextDate: "2026-12-20", amountPaise: 19900, ...over }) as SubscriptionItem;
const iou = (over: Partial<IouView>) => ({ id: "i1", counterparty: "Asha", direction: "I_OWE", amountPaise: 500, settledPaise: 0, dueDate: "2026-12-18", ...over }) as IouView;
const now = new Date(2026, 11, 10, 12);

describe("phone notifications", () => {
  it("fires at 9am, the chosen number of days before", () => {
    const [n] = upcomingNotifications([sub({})], [], now);
    expect(n!.at).toEqual(new Date(2026, 11, 17, 9));
    expect(n!.body).toBe("Due in 3 days.");
  });
  it("never includes an amount", () => {
    const all = upcomingNotifications([sub({})], [iou({})], now);
    expect(all).toHaveLength(2);
    expect(JSON.stringify(all.map((n) => [n.title, n.body]))).not.toMatch(/₹|199|500/);
  });
  it("skips the past, paused bills, bills without a reminder and settled debts", () => {
    expect(upcomingNotifications([sub({ nextDate: "2026-12-11" }), sub({ status: "PAUSED" }), sub({ reminderDays: null as never })], [iou({ settledPaise: 500 })], now)).toEqual([]);
  });
  it("gives each reminder a stable id", () => {
    expect(upcomingNotifications([sub({})], [], now)[0]!.id).toBe(upcomingNotifications([sub({})], [], now)[0]!.id);
  });
});
