import { describe, expect, it } from "vitest";
import { splitInputSchema } from "@fin/shared";
import type { AnalyticsTxn } from "../src/services/analytics";
import { budgetWarnings } from "../src/services/insights";
import { challengeView, emergencyInfo, essentialMonthly, goalView, monthlyPace, streaks, type GoalRow } from "../src/services/goals";
import { personBalances, splitEqually, splitToIous } from "../src/services/splits";

const today = "2026-12-10";
const goal = (over: Partial<GoalRow> = {}): GoalRow => ({ id: "g", kind: "SAVINGS", name: "Goa", icon: "plane", targetPaise: 6_000_000, savedPaise: 0, deadline: null, coverMonths: null, ...over });
const paid = (date: string, amountPaise: number) => ({ goalId: "g", date, amountPaise });

const categories = [
  { id: "food", name: "Food & Dining" },
  { id: "rent", name: "Rent & Housing" },
  { id: "move", name: "Transfers" },
];
let n = 0;
const txn = (date: string, amountPaise: number, categoryId: string | null = "food"): AnalyticsTxn => ({ id: `t${n++}`, date, amountPaise, categoryId, merchant: "M", description: "M" });

describe("savings goals", () => {
  it("suggests enough each month to arrive by the deadline", () => {
    expect(goalView(goal({ deadline: "2027-06-10" }), [], today).suggestedMonthlyPaise).toBe(1_000_000);
  });
  it("spreads over a year without a deadline, in whole rupees", () => {
    expect(goalView(goal({ targetPaise: 1_000_000 }), [], today).suggestedMonthlyPaise).toBe(83_400);
  });
  it("projects a finish date from what you actually put in", () => {
    const v = goalView(goal({ savedPaise: 2_000_000, deadline: "2027-12-01" }), [paid("2026-10-11", 1_000_000), paid("2026-11-10", 1_000_000)], today);
    expect(v).toMatchObject({ pacePaise: 1_000_000, projectedDate: "2027-04-10", status: "on-track", pct: 33 });
  });
  it("says when the pace is too slow", () => {
    expect(goalView(goal({ deadline: "2027-02-01" }), [paid("2026-12-01", 100_000)], today).status).toBe("behind");
  });
  it("handles reached and overdue goals", () => {
    expect(goalView(goal({ savedPaise: 7_000_000 }), [], today)).toMatchObject({ status: "reached", pct: 100, suggestedMonthlyPaise: 0, projectedDate: null });
    expect(goalView(goal({ deadline: "2026-11-01" }), [], today).status).toBe("overdue");
  });
  it("has no pace when withdrawals cancel deposits or everything is old", () => {
    expect(monthlyPace([paid("2026-12-01", 500), paid("2026-12-02", -500)], today)).toBeNull();
    expect(monthlyPace([paid("2026-01-01", 500)], today)).toBeNull();
  });
});

describe("emergency fund", () => {
  const history = [txn("2026-09-05", -1_800_000, "rent"), txn("2026-10-05", -2_000_000, "rent"), txn("2026-11-05", -1_900_000, "rent"), txn("2026-11-06", -900_000, "food")];
  it("uses the middle month of essential spending only", () => {
    expect(essentialMonthly(history, categories, today)).toBe(1_900_000);
  });
  it("turns savings into months covered", () => {
    expect(emergencyInfo([goal({ kind: "EMERGENCY", savedPaise: 5_700_000 })], 1_900_000).monthsCovered).toBe(3);
    expect(emergencyInfo([], 1_900_000).monthsCovered).toBeNull();
    expect(emergencyInfo([goal({ kind: "EMERGENCY" })], 0).monthsCovered).toBeNull();
  });
});

describe("no-spend streaks", () => {
  const txns = [txn("2026-12-01", -100), txn("2026-12-06", -100), txn("2026-12-08", -1_800_000, "rent"), txn("2026-12-09", -500, "move"), txn("2026-12-20", -100)];
  it("is not broken by rent, transfers or future-dated rows", () => {
    expect(streaks(txns, categories, today)).toEqual({ current: 4, best: 4, last30: 8, lastEntry: "2026-12-09" });
  });
  it("is zero with no history", () => {
    expect(streaks([], categories, today)).toEqual({ current: 0, best: 0, last30: 0, lastEntry: null });
  });
  it("marks each day of a challenge", () => {
    const c = challengeView({ id: "c", startDate: "2026-12-05", days: 7 }, txns, categories, today);
    expect(c.days.map((d) => d.state)).toEqual(["clean", "spent", "clean", "clean", "clean", "clean", "future"]);
    expect(c).toMatchObject({ cleanDays: 5, spentDays: 1, endDate: "2026-12-11", finished: false });
  });
});

describe("splits", () => {
  it("never loses a paisa", () => {
    expect(splitEqually(100, 3)).toEqual([34, 33, 33]);
  });
  it("makes each friend owe you when you paid", () => {
    const out = splitToIous({ description: "Dinner", totalPaise: 90_000, friends: ["Asha", "Ravi"], paidBy: "me" });
    expect(out.map((i) => [i.counterparty, i.direction, i.amountPaise])).toEqual([["Asha", "OWED_TO_ME", 30_000], ["Ravi", "OWED_TO_ME", 30_000]]);
  });
  it("records only your share when a friend paid", () => {
    expect(splitToIous({ description: "Cab", totalPaise: 90_000, friends: ["Asha", "Ravi"], paidBy: "Ravi" })).toEqual([{ counterparty: "Ravi", direction: "I_OWE", amountPaise: 30_000, note: "Cab" }]);
  });
  it("respects exact shares and skips zero ones", () => {
    expect(splitToIous({ description: "x", totalPaise: 1000, friends: ["A", "B"], paidBy: "me", shares: [700, 0] })).toHaveLength(1);
  });
  it("rejects shares bigger than the bill, repeated names and an unlisted payer", () => {
    const base = { description: "x", totalPaise: 1000, friends: ["A"], paidBy: "me" };
    expect(splitInputSchema.safeParse({ ...base, shares: [1001] }).success).toBe(false);
    expect(splitInputSchema.safeParse({ ...base, friends: ["A", "a"] }).success).toBe(false);
    expect(splitInputSchema.safeParse({ ...base, paidBy: "Z" }).success).toBe(false);
  });
  it("nets what you owe each other, ignoring settled amounts and letter case", () => {
    expect(personBalances([
      { counterparty: "Asha", direction: "OWED_TO_ME", amountPaise: 500, settledPaise: 100 },
      { counterparty: "asha", direction: "I_OWE", amountPaise: 150, settledPaise: 0 },
      { counterparty: "Ravi", direction: "I_OWE", amountPaise: 900, settledPaise: 900 },
    ])).toEqual([{ name: "Asha", netPaise: 250, openCount: 2 }]);
  });
});

describe("overall budget alerts", () => {
  const base = { categories, budgets: [], subscriptions: [], today, txns: [txn("2026-12-02", -90_000)] };
  it("warns in plain words near the limit and when over", () => {
    expect(budgetWarnings({ ...base, overallBudgetPaise: 100_000 })[0]?.title).toBe("90% of your monthly budget is used");
    expect(budgetWarnings({ ...base, overallBudgetPaise: 50_000 })[0]?.title).toBe("You're over your monthly budget");
  });
  it("says nothing without one", () => {
    expect(budgetWarnings(base)).toEqual([]);
  });
});
