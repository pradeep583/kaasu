import { afterEach, describe, expect, it } from "vitest";
import { setAmountsHidden, type Transaction } from "@fin/shared";
import { compactAmount, monthCells, shiftMonth, summarizeDays } from "./calendar";

const t = (date: string, amountPaise: number) => ({ id: `${date}${amountPaise}`, date, amountPaise }) as Transaction;

describe("calendar", () => {
  afterEach(() => setAmountsHidden(false));

  it("lines the 1st up under the right weekday, Monday first", () => {
    const dec = monthCells("2026-12"); // 1 December 2026 is a Tuesday
    expect(dec.slice(0, 2)).toEqual([null, "2026-12-01"]);
    expect(dec.filter(Boolean)).toHaveLength(31);
    expect(monthCells("2028-02").filter(Boolean)).toHaveLength(29);
  });

  it("moves between months and years", () => {
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2027-01", -1)).toBe("2026-12");
  });

  it("adds up money in and out for each day", () => {
    const days = summarizeDays([t("2026-12-03", -25000), t("2026-12-03", 100000), t("2026-12-04", -500)]);
    expect(days.get("2026-12-03")).toMatchObject({ inPaise: 100000, outPaise: 25000, netPaise: 75000 });
    expect(days.get("2026-12-04")?.items).toHaveLength(1);
    expect(days.has("2026-12-05")).toBe(false);
  });

  it("shortens amounts to fit a small square", () => {
    expect(compactAmount(-45000)).toBe("−450");
    expect(compactAmount(-120000)).toBe("−1.2k");
    expect(compactAmount(9000000)).toBe("+90k");
    expect(compactAmount(-12000000)).toBe("−1.2L");
    expect(compactAmount(0)).toBe("0");
  });

  it("shows no amount when amounts are hidden", () => {
    setAmountsHidden(true);
    expect(compactAmount(-45000)).toBe("");
  });
});
