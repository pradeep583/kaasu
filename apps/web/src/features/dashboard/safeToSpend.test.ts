import { describe, expect, it } from "vitest";
import { billsDue, safeToSpend } from "./safeToSpend";

const base = { today: "2026-12-11", budgetPaise: 3_000_000, incomePaise: 9_000_000, spentPaise: 800_000, bills: [] };

describe("safe to spend", () => {
  it("shares what's left over the days left, counting today", () => {
    // 22,000 rupees over 21 days (11th to 31st).
    expect(safeToSpend(base)).toMatchObject({ daysLeft: 21, leftPaise: 2_200_000, perDayPaise: 104_700, basis: "budget" });
  });

  it("sets aside bills still to come this month, but not paid or next month's ones", () => {
    const bills = [
      { amountPaise: 100_000, date: "2026-12-15" },
      { amountPaise: 50_000, date: "2026-12-11" },
      { amountPaise: 999_999, date: "2026-12-01" },
      { amountPaise: 999_999, date: "2027-01-03" },
    ];
    expect(billsDue(bills, "2026-12-11")).toBe(150_000);
    expect(safeToSpend({ ...base, bills })!.leftPaise).toBe(2_050_000);
  });

  it("counts every remaining week of a weekly bill", () => {
    expect(billsDue([{ amountPaise: 100, date: "2026-12-14", weekly: true }], "2026-12-11")).toBe(300); // 14, 21, 28
  });

  it("falls back to income without a budget, and shows nothing without either", () => {
    expect(safeToSpend({ ...base, budgetPaise: 0 })!.basis).toBe("income");
    expect(safeToSpend({ ...base, budgetPaise: 0, incomePaise: 0 })).toBeNull();
  });

  it("never suggests a negative amount", () => {
    expect(safeToSpend({ ...base, spentPaise: 3_500_000 })).toMatchObject({ perDayPaise: 0, leftPaise: -500_000 });
  });

  it("gives the whole remainder on the last day", () => {
    expect(safeToSpend({ ...base, today: "2026-12-31" })).toMatchObject({ daysLeft: 1, perDayPaise: 2_200_000 });
  });
});
