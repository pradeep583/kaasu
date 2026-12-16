import { describe, expect, it } from "vitest";
import type { Category, Transaction } from "@fin/shared";
import { compareWords, summarizeWeek, weekRange } from "./week";

const t = (date: string, amountPaise: number, categoryId: string | null = null) => ({ id: `${date}${amountPaise}`, date, amountPaise, categoryId }) as Transaction;
const TODAY = "2026-12-10"; // a Thursday

describe("this week", () => {
  it("runs Monday to Sunday and reaches back one week", () => {
    expect(weekRange(TODAY)).toEqual({ from: "2026-11-30", monday: "2026-12-07", to: "2026-12-13" });
    expect(weekRange("2026-12-13").monday).toBe("2026-12-07"); // Sunday belongs to the week before it
  });

  it("totals each day and ignores transfers", () => {
    const transfers = [{ id: "x", name: "Transfers" }] as Category[];
    const w = summarizeWeek([t("2026-12-07", -1000), t("2026-12-07", 5000), t("2026-12-08", -9999, "x")], transfers, TODAY);
    expect(w.days[0]).toMatchObject({ spentPaise: 1000, earnedPaise: 5000 });
    expect(w.days[1]).toMatchObject({ spentPaise: 0 });
    expect(w).toMatchObject({ spentPaise: 1000, earnedPaise: 5000 });
  });

  it("compares with the same days of last week only", () => {
    const w = summarizeWeek([t("2026-12-09", -8800), t("2026-12-01", -10000), t("2026-12-05", -50000)], [], TODAY);
    expect(w.lastSpentPaise).toBe(10000); // Saturday the 5th is later in the week than today
    expect(compareWords(w.spentPaise, w.lastSpentPaise)).toBe("12% less than last week");
  });

  it("says it plainly at the edges", () => {
    expect(compareWords(150, 100)).toBe("50% more than last week");
    expect(compareWords(100, 100)).toBe("About the same as last week");
    expect(compareWords(500, 100)).toBe("5 times as much as last week");
    expect(compareWords(500, 0)).toBe("Nothing was spent by this day last week");
    expect(compareWords(0, 0)).toBe("No spending this week or last week");
  });
});
