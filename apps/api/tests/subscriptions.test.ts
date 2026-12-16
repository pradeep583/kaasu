import { describe, expect, it } from "vitest";
import type { SubscriptionItem, SubscriptionCandidate } from "@fin/shared";
import { matchService, subscriptionCosts } from "@fin/shared";
import {
  addCycle, buildOverview, detectedToItem, mergeItems, nameMatches, rollForward, rowToItem, summarize, suggestCancellations,
  type SubscriptionRow,
} from "../src/services/subscriptions";

const TODAY = "2026-12-09";
const row = (o: Partial<SubscriptionRow> = {}): SubscriptionRow => ({
  id: "s1", merchant: "Netflix", cadence: "MONTHLY", amountPaise: 79900, previousAmountPaise: null, nextDate: "2027-01-03", status: "ACTIVE",
  source: "MANUAL", method: "CARD", categoryId: null, reminderDays: 3, notes: null, logoKey: "netflix", domain: "netflix.com", ...o,
});
const item = (o: Partial<SubscriptionRow> = {}) => rowToItem(row(o), TODAY);
const noCharges = { lastChargeFor: () => null, dataThrough: null };

describe("billing cycles", () => {
  it("adds weekly, monthly, quarterly and yearly cycles", () => {
    expect(addCycle("2026-12-09", "WEEKLY")).toBe("2026-12-16");
    expect(addCycle("2026-12-09", "MONTHLY")).toBe("2027-01-09");
    expect(addCycle("2026-12-09", "QUARTERLY")).toBe("2027-03-09");
    expect(addCycle("2026-12-09", "YEARLY")).toBe("2027-12-09");
  });
  it("clamps to month end", () => {
    expect(addCycle("2027-01-31", "MONTHLY")).toBe("2027-02-28");
    expect(addCycle("2028-02-29", "YEARLY")).toBe("2029-02-28");
  });
  it("goes backwards with a negative count", () => {
    expect(addCycle("2026-12-09", "MONTHLY", -2)).toBe("2026-10-09");
    expect(addCycle("2026-12-09", "WEEKLY", -2)).toBe("2026-11-25");
  });
});

describe("rollForward", () => {
  it("keeps a future date", () => expect(rollForward("2027-01-03", "MONTHLY", TODAY)).toBe("2027-01-03"));
  it("keeps today", () => expect(rollForward(TODAY, "MONTHLY", TODAY)).toBe(TODAY));
  it("moves a past monthly date to the next upcoming charge", () => expect(rollForward("2026-09-03", "MONTHLY", TODAY)).toBe("2027-01-03"));
  it("handles weekly dates far in the past without hanging", () => {
    const d = rollForward("2020-01-01", "WEEKLY", TODAY);
    expect(d >= TODAY).toBe(true);
    expect(d < "2026-12-17").toBe(true);
  });
});

describe("rowToItem", () => {
  it("computes days until and costs", () => {
    const i = item();
    expect(i.daysUntil).toBe(25);
    expect(i.monthlyCostPaise).toBe(79900);
    expect(i.annualCostPaise).toBe(958800);
  });
  it("converts quarterly and yearly to a monthly figure", () => {
    expect(subscriptionCosts(120000, "QUARTERLY")).toEqual({ annualPaise: 480000, monthlyPaise: 40000 });
    expect(item({ cadence: "YEARLY", amountPaise: 119900 }).monthlyCostPaise).toBe(9992);
  });
  it("rolls an overdue active subscription forward but leaves a paused one", () => {
    expect(item({ nextDate: "2026-11-20" }).nextDate).toBe("2026-12-20");
    const paused = item({ nextDate: "2026-11-20", status: "PAUSED" });
    expect(paused.nextDate).toBe("2026-11-20");
    expect(paused.daysUntil).toBeLessThan(0);
  });
  it("flags a price change recorded on edit", () => {
    expect(item({ previousAmountPaise: 64900 }).priceChanged).toBe(true);
    expect(item({ previousAmountPaise: 79900 }).priceChanged).toBe(false);
  });
});

describe("matching statement text to a subscription", () => {
  it("finds the name inside noisy merchant text", () => {
    expect(nameMatches("UPI/402917733/NETFLIX COM/okhdfc", "Netflix", "netflix")).toBe(true);
  });
  it("uses catalog aliases", () => {
    expect(nameMatches("SPOTIFY INDIA", "Spotify", "spotify")).toBe(true);
    expect(nameMatches("DISNEY HOTSTAR MUMBAI", "JioHotstar", "hotstar")).toBe(true);
  });
  it("does not match unrelated text or very short names", () => {
    expect(nameMatches("ZOMATO ORDER", "Netflix", "netflix")).toBe(false);
    expect(nameMatches("ABC STORES", "ab", null)).toBe(false);
  });
  it("finds a catalog service from free text", () => {
    expect(matchService("UPI/NETFLIX COM")?.key).toBe("netflix");
    expect(matchService("local kirana")).toBeUndefined();
  });
});

describe("merging tracked and detected", () => {
  const cand: SubscriptionCandidate = {
    merchant: "SPOTIFY INDIA", cadence: "MONTHLY", amountPaise: 11900, lastDate: "2026-12-05", nextDate: "2027-01-05", occurrences: 4,
    priceChanged: false, previousAmountPaise: null, monthlyCostPaise: 11900, annualCostPaise: 142800,
  };
  it("labels detected items and recognises the catalog name", () => {
    const d = detectedToItem(cand, TODAY);
    expect(d).toMatchObject({ id: null, source: "DETECTED", name: "Spotify", logoKey: "spotify" });
  });
  it("hides a detected item you already track", () => {
    const merged = mergeItems([item({ id: "x", merchant: "Spotify", logoKey: "spotify" })], [detectedToItem(cand, TODAY)]);
    expect(merged).toHaveLength(1);
    expect(merged[0]!.source).toBe("MANUAL");
  });
  it("keeps a detected item you do not track, sorted by due date", () => {
    const merged = mergeItems([item()], [detectedToItem(cand, TODAY)]);
    expect(merged.map((m) => m.name)).toEqual(["Netflix", "Spotify"]);
  });
});

describe("totals", () => {
  it("counts only active subscriptions in the cost", () => {
    const t = summarize([item(), item({ id: "2", merchant: "Spotify", amountPaise: 11900, logoKey: "spotify" }), item({ id: "3", merchant: "Old", status: "PAUSED" }), item({ id: "4", merchant: "Gone", status: "CANCELLED" })]);
    expect(t).toEqual({ activeCount: 2, pausedCount: 1, monthlyPaise: 91800, annualPaise: 1101600 });
  });
});

describe("cancel suggestions", () => {
  it("flags overlapping video services and saves the costliest", () => {
    const s = suggestCancellations([item(), item({ id: "2", merchant: "JioHotstar", amountPaise: 29900, logoKey: "hotstar" })], noCharges);
    expect(s).toHaveLength(1);
    expect(s[0]).toMatchObject({ kind: "overlap", savesAnnualPaise: 958800 });
    expect(s[0]!.detail).toContain("Netflix");
  });
  it("does not flag two phone plans or paused services", () => {
    const phones = [item({ id: "a", merchant: "Jio", logoKey: "jio" }), item({ id: "b", merchant: "Airtel", logoKey: "airtel" })];
    expect(suggestCancellations(phones, noCharges)).toEqual([]);
    expect(suggestCancellations([item(), item({ id: "2", merchant: "Hotstar", logoKey: "hotstar", status: "PAUSED" })], noCharges)).toEqual([]);
  });
  it("flags a price hike", () => {
    const s = suggestCancellations([item({ previousAmountPaise: 64900 })], noCharges);
    expect(s[0]).toMatchObject({ kind: "price-hike" });
    expect(s[0]!.detail).toContain("₹649");
  });
  it("flags a tracked subscription with no charge in the statements, but not without imported data", () => {
    expect(suggestCancellations([item()], { lastChargeFor: () => null, dataThrough: null })).toEqual([]);
    const s = suggestCancellations([item()], { lastChargeFor: () => null, dataThrough: TODAY });
    expect(s[0]).toMatchObject({ kind: "not-seen", savesAnnualPaise: 958800 });
  });
  it("does not flag one with a recent charge", () => {
    expect(suggestCancellations([item()], { lastChargeFor: () => "2026-12-03", dataThrough: TODAY })).toEqual([]);
  });
  it("never flags a detected-only subscription as not seen", () => {
    const d = detectedToItem({ merchant: "NETFLIX", cadence: "MONTHLY", amountPaise: 79900, lastDate: "2026-12-03", nextDate: "2027-01-03", occurrences: 3, priceChanged: false, previousAmountPaise: null, monthlyCostPaise: 79900, annualCostPaise: 958800 }, TODAY);
    expect(suggestCancellations([d], { lastChargeFor: () => null, dataThrough: TODAY })).toEqual([]);
  });
  it("orders by yearly saving", () => {
    const s = suggestCancellations(
      [item({ previousAmountPaise: 1 }), item({ id: "2", merchant: "Spotify", amountPaise: 11900, logoKey: "spotify", previousAmountPaise: 1 })],
      noCharges,
    );
    expect(s.map((x) => x.names[0])).toEqual(["Netflix", "Spotify"]);
  });
});

describe("overview", () => {
  it("bundles items, totals and suggestions", () => {
    const o = buildOverview([item()], [], noCharges, TODAY);
    expect(o.today).toBe(TODAY);
    expect(o.items).toHaveLength(1);
    expect(o.totals.monthlyPaise).toBe(79900);
  });
});
