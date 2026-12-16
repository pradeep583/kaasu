import { describe, expect, it } from "vitest";
import { crossed } from "./budgetAlerts";

const food = (spentPaise: number) => [{ key: "food", name: "Food", spentPaise, limitPaise: 1000 }];

describe("budget alerts", () => {
  it("reports 80% and 100% once each in a month", () => {
    const a = crossed(food(800), "2026-12", null);
    expect(a.alerts.map((x) => x.level)).toEqual([80]);
    expect(crossed(food(900), "2026-12", a.fired).alerts).toEqual([]);
    const b = crossed(food(1000), "2026-12", a.fired);
    expect(b.alerts.map((x) => x.level)).toEqual([100]);
    expect(crossed(food(1500), "2026-12", b.fired).alerts).toEqual([]);
  });
  it("says only the higher one when both are passed at once", () => {
    const a = crossed(food(2000), "2026-12", null);
    expect(a.alerts.map((x) => x.level)).toEqual([100]);
    expect(a.fired.ids.sort()).toEqual(["food:100", "food:80"]);
  });
  it("starts again in a new month and forgets removed budgets", () => {
    const a = crossed(food(800), "2026-12", null);
    expect(crossed(food(800), "2027-01", a.fired).alerts).toHaveLength(1);
    expect(crossed([], "2026-12", a.fired).fired.ids).toEqual([]);
  });
});
