import { describe, expect, it } from "vitest";
import type { SubscriptionItem } from "@fin/shared";
import { buildSummary, dailyAverage, shiftMonth, type AnalyticsTxn } from "../src/services/analytics";
import { budgetWarnings, buildInsights, duplicateCharges, monthlySummary, priceHikes, unusualSpends, upcomingCharges, type InsightInput } from "../src/services/insights";

const categories = [
  { id: "food", name: "Food & Dining" },
  { id: "rent", name: "Rent & Housing" },
  { id: "salary", name: "Salary" },
  { id: "move", name: "Transfers" },
];

let n = 0;
const txn = (date: string, amountPaise: number, categoryId: string | null = "food", merchant = `M${n}`): AnalyticsTxn => ({
  id: `t${n++}`, date, amountPaise, categoryId, merchant, description: merchant,
});

const input = (over: Partial<InsightInput>): InsightInput => ({ txns: [], categories, budgets: [], subscriptions: [], today: "2026-12-10", ...over });

const sub = (over: Partial<SubscriptionItem>) => ({ name: "Netflix", status: "ACTIVE", amountPaise: 64900, monthlyCostPaise: 64900, nextDate: "2026-12-15", daysUntil: 5, priceChanged: false, previousAmountPaise: null, ...over }) as SubscriptionItem;

describe("monthly summary", () => {
  const txns = [
    txn("2026-12-01", 10_000_000, "salary"),
    txn("2026-12-02", -1_800_000, "rent", "LANDLORD"),
    txn("2026-12-03", -100_000, "food", "SWIGGY"),
    txn("2026-12-04", -100_000, "food", "SWIGGY"),
    txn("2026-12-05", -2_500_000, "move"),
    txn("2026-11-10", -500_000, "food"),
  ];
  const s = buildSummary({ txns, categories, openingBalancePaise: 1_000_000, month: "2026-12", today: "2026-12-10" });

  it("leaves transfers between your own accounts out of income and spending", () => {
    expect(s.expensePaise).toBe(2_000_000);
    expect(s.incomePaise).toBe(10_000_000);
    expect(s.byCategory.map((c) => c.name)).toEqual(["Rent & Housing", "Food & Dining"]);
  });
  it("still counts every transaction in the balance", () => {
    expect(s.balancePaise).toBe(1_000_000 + 10_000_000 - 1_800_000 - 200_000 - 2_500_000 - 500_000);
  });
  it("works out spent, saved and category shares", () => {
    expect(s).toMatchObject({ savedPaise: 8_000_000, spentPct: 20, savedPct: 80, previousExpensePaise: 500_000 });
    expect(s.byCategory.map((c) => c.pct)).toEqual([90, 10]);
  });
  it("gives six months oldest first, with empty months as zero", () => {
    expect(s.trend.map((p) => p.month)).toEqual(["2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"]);
    expect(s.trend[0]).toMatchObject({ incomePaise: 0, expensePaise: 0 });
  });
  it("groups merchants and finds the biggest expense", () => {
    expect(s.topMerchants[1]).toEqual({ name: "Swiggy", amountPaise: 200_000, count: 2 });
    expect(s.biggest?.amountPaise).toBe(1_800_000);
  });
  it("orders colors by all-time spending, not this month's", () => {
    expect(s.colorOrder).toEqual(["rent", "food"]);
  });
  it("has no percentages without income", () => {
    const none = buildSummary({ txns: [txn("2026-12-01", -100)], categories, openingBalancePaise: 0, month: "2026-12", today: "2026-12-10" });
    expect(none).toMatchObject({ spentPct: null, savedPct: null, previousExpensePaise: null });
  });
});

describe("dates", () => {
  it("crosses year boundaries", () => {
    expect(shiftMonth("2027-01", -1)).toBe("2026-12");
  });
  it("averages the current month over days elapsed, ignoring future-dated rows", () => {
    const t = [txn("2026-12-02", -100_000), txn("2026-12-20", -900_000)];
    expect(dailyAverage(t, "2026-12", "2026-12-10")).toEqual({ dailyAveragePaise: 10_000, daysCounted: 10 });
  });
  it("averages a past month over all its days", () => {
    expect(dailyAverage([txn("2026-11-02", -300_000)], "2026-11", "2026-12-10")).toEqual({ dailyAveragePaise: 10_000, daysCounted: 30 });
  });
});

describe("insights", () => {
  it("warns at 80% of a budget and flags going over", () => {
    const budgets = [{ categoryId: "food", limitPaise: 100_000 }, { categoryId: "rent", limitPaise: 100_000 }];
    const out = budgetWarnings(input({ budgets, txns: [txn("2026-12-02", -85_000), txn("2026-12-02", -120_000, "rent")] }));
    expect(out.map((i) => i.severity)).toEqual(["warning", "critical"]);
  });
  it("calls an exactly used budget fully used, without alarm", () => {
    const [i] = budgetWarnings(input({ budgets: [{ categoryId: "food", limitPaise: 100_000 }], txns: [txn("2026-12-02", -100_000)] }));
    expect(i).toMatchObject({ severity: "info", title: "Food & Dining budget is fully used" });
  });
  it("ignores future-dated rows when looking for double charges", () => {
    expect(duplicateCharges(input({ txns: [txn("2026-12-15", -48_650, "food", "ZOMATO"), txn("2026-12-15", -48_650, "food", "ZOMATO")] }))).toHaveLength(0);
  });
  it("stays quiet under 80%", () => {
    expect(budgetWarnings(input({ budgets: [{ categoryId: "food", limitPaise: 100_000 }], txns: [txn("2026-12-02", -79_000)] }))).toEqual([]);
  });
  it("spots a spend far above normal, only with enough history", () => {
    const usual = ["2026-10-01", "2026-10-08", "2026-10-15", "2026-10-22"].map((d) => txn(d, -30_000));
    const big = txn("2026-12-05", -400_000);
    expect(unusualSpends(input({ txns: [...usual, big] }))).toHaveLength(1);
    expect(unusualSpends(input({ txns: [...usual.slice(1), big] }))).toHaveLength(0);
  });
  it("spots the same charge twice in a day, but not tiny repeats or different days", () => {
    expect(duplicateCharges(input({ txns: [txn("2026-12-05", -48_650, "food", "ZOMATO"), txn("2026-12-05", -48_650, "food", "ZOMATO")] }))).toHaveLength(1);
    expect(duplicateCharges(input({ txns: [txn("2026-12-05", -2_000, "food", "CHAI"), txn("2026-12-05", -2_000, "food", "CHAI")] }))).toHaveLength(0);
    expect(duplicateCharges(input({ txns: [txn("2026-12-04", -48_650, "food", "ZOMATO"), txn("2026-12-05", -48_650, "food", "ZOMATO")] }))).toHaveLength(0);
  });
  it("reports price rises, not price cuts", () => {
    expect(priceHikes(input({ subscriptions: [sub({ priceChanged: true, previousAmountPaise: 49900 })] }))).toHaveLength(1);
    expect(priceHikes(input({ subscriptions: [sub({ priceChanged: true, previousAmountPaise: 79900 })] }))).toHaveLength(0);
  });
  it("totals charges due within two weeks", () => {
    const [i] = upcomingCharges(input({ subscriptions: [sub({}), sub({ name: "Spotify", amountPaise: 11900, daysUntil: 2 }), sub({ name: "Later", daysUntil: 40 })] }));
    expect(i?.title).toContain("₹768");
    expect(i?.detail).toContain("Spotify");
  });
  it("compares month to date with the same days last month", () => {
    const m = monthlySummary([txn("2026-12-05", -150_000), txn("2026-11-05", -100_000), txn("2026-11-25", -900_000)], categories, "2026-12-10");
    expect(m.previousExpensePaise).toBe(100_000);
    expect(m.text).toContain("50% more");
  });
  it("puts the most urgent first and copes with no data", () => {
    const report = buildInsights(input({ budgets: [{ categoryId: "food", limitPaise: 1000 }], txns: [txn("2026-12-02", -200_000), txn("2026-12-01", 500_000, "salary")] }));
    expect(report.insights[0]?.severity).toBe("critical");
    expect(buildInsights(input({})).insights).toEqual([]);
  });
});
