import { describe, expect, it } from "vitest";
import type { CategorySlice } from "@fin/shared";
import { compactINR, donutParts, niceTicks } from "./chart-math";

const slice = (categoryId: string | null, amountPaise: number): CategorySlice => ({ categoryId, name: categoryId ?? "No category", amountPaise, pct: 10 });

describe("donut parts", () => {
  const order = ["rent", "food", "shop", "fuel", "fun", "gym", "pets"];

  it("keeps a category's color when other categories drop out", () => {
    const a = donutParts([slice("rent", 5), slice("food", 4), slice("shop", 3)], order);
    const b = donutParts([slice("shop", 3)], order);
    expect(b[0]!.color).toBe(a[2]!.color);
  });
  it("gives a newcomer a free color without repeating one", () => {
    const parts = donutParts([slice("pets", 9), slice("rent", 5), slice("gym", 4)], order);
    expect(new Set(parts.map((p) => p.color)).size).toBe(3);
    expect(parts.find((p) => p.key === "rent")!.color).toBe("var(--viz-1)");
  });
  it("folds the tail and uncategorized spending into one grey part", () => {
    const parts = donutParts([...order.map((id, i) => slice(id, 100 - i)), slice(null, 5)], order);
    expect(parts).toHaveLength(6);
    expect(parts[5]).toMatchObject({ name: "Everything else", amountPaise: 95 + 94 + 5, color: "var(--viz-rest)" });
  });
  it("names the grey part when it holds just one thing", () => {
    expect(donutParts([slice(null, 5)], order)[0]!.name).toBe("No category");
  });
});

describe("axis", () => {
  it("covers the data with round steps from zero", () => {
    expect(niceTicks(0, 9_000_000)).toEqual([0, 2_500_000, 5_000_000, 7_500_000, 10_000_000]);
  });
  it("reaches below zero for a loss", () => {
    const t = niceTicks(-30, 70);
    expect(t[0]).toBeLessThanOrEqual(-30);
    expect(t).toContain(0);
    expect(t.at(-1)).toBeGreaterThanOrEqual(70);
  });
  it("copes with all zeros", () => {
    expect(niceTicks(0, 0)).toEqual([0]);
  });
  it("shortens rupees the Indian way", () => {
    expect([50_000, 2_500_000, 15_000_000, 2_000_000_000, -100_000].map(compactINR)).toEqual(["₹500", "₹25k", "₹1.5L", "₹2Cr", "−₹1k"]);
  });
});
