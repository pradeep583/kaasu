import { describe, expect, it } from "vitest";
import type { IouView, SubscriptionItem } from "@fin/shared";
import { dueReminders, when } from "./reminders";

const sub = (over: Partial<SubscriptionItem>) => ({ id: "s", name: "Netflix", status: "ACTIVE", amountPaise: 64900, nextDate: "2026-12-12", daysUntil: 2, reminderDays: 3, ...over }) as SubscriptionItem;
const iou = (over: Partial<IouView>): IouView => ({ id: "i", counterparty: "Asha", direction: "I_OWE", amountPaise: 500, settledPaise: 0, note: null, dueDate: "2026-12-11", settledAt: null, createdAt: "", fromSplit: false, ...over });

describe("bill reminders", () => {
  it("shows a subscription only inside its reminder window", () => {
    expect(dueReminders([sub({})], [], "2026-12-10")).toHaveLength(1);
    expect(dueReminders([sub({ daysUntil: 4 })], [], "2026-12-10")).toHaveLength(0);
  });
  it("respects no reminder, paused and cancelled", () => {
    expect(dueReminders([sub({ reminderDays: null }), sub({ status: "PAUSED" }), sub({ status: "CANCELLED" })], [], "2026-12-10")).toEqual([]);
  });
  it("includes money due soon or late, but not settled or far off", () => {
    const out = dueReminders([], [iou({}), iou({ id: "late", dueDate: "2026-12-01" }), iou({ id: "paid", settledPaise: 500 }), iou({ id: "later", dueDate: "2027-01-01" })], "2026-12-10");
    expect(out.map((r) => r.title)).toEqual(["You owe Asha, 9 days overdue", "You owe Asha, due tomorrow"]);
  });
  it("puts the most urgent first", () => {
    expect(dueReminders([sub({})], [iou({})], "2026-12-10")[0]!.link).toContain("friends");
  });
  it("words the timing", () => {
    expect([-1, 0, 1, 5].map(when)).toEqual(["1 day overdue", "due today", "due tomorrow", "due in 5 days"]);
  });
});
