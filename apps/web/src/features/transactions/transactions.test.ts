import { describe, expect, it } from "vitest";
import type { Transaction } from "@fin/shared";
import { activeFilterCount, buildQuery, defaultFilters } from "./filters";
import { dayLabel, groupByDay, timeOf } from "./groupByDay";

const NOW = new Date(2026, 11, 9);
const f = (o: Partial<ReturnType<typeof defaultFilters>> = {}) => ({ ...defaultFilters("2026-12"), ...o });
const t = (id: string, date: string, amountPaise: number): Transaction => ({
  id, accountId: "a", date, description: id, merchant: id, amountPaise, categoryId: null, needsReview: false,
  method: null, tags: [], note: null, occurredAt: null, recurringId: null, categorySource: null, confidence: null,
});

describe("buildQuery", () => {
  it("uses the month by default and nothing else", () => expect(buildQuery(f(), NOW).toString()).toBe("month=2026-12"));
  it("drops the date range while searching all time", () => expect(buildQuery(f({ q: " zomato " }), NOW).toString()).toBe("q=zomato"));
  it("computes the last 30 days including today", () => expect(buildQuery(f({ range: "last30" }), NOW).get("from")).toBe("2026-11-10"));
  it("starts the year at 1 Jan", () => expect(buildQuery(f({ range: "year" }), NOW).get("from")).toBe("2026-01-01"));
  it("sends no date for all time", () => expect(buildQuery(f({ range: "all" }), NOW).toString()).toBe(""));
  it("passes a custom range", () => expect(buildQuery(f({ range: "custom", from: "2026-11-01", to: "2026-11-15" }), NOW).toString()).toBe("from=2026-11-01&to=2026-11-15"));
  it("turns rupee amounts into paise and ignores junk", () => {
    const q = buildQuery(f({ min: "1,500", max: "abc" }), NOW);
    expect(q.get("min")).toBe("150000");
    expect(q.has("max")).toBe(false);
  });
  it("sends the other filters", () => {
    const q = buildQuery(f({ categoryId: "none", type: "DEBIT", method: "UPI", accountId: "a1", needsReview: true, sort: "spend_desc" }), NOW);
    expect(Object.fromEntries(q)).toMatchObject({ categoryId: "none", type: "DEBIT", method: "UPI", accountId: "a1", needsReview: "true", sort: "spend_desc" });
  });
});

describe("activeFilterCount", () => {
  it("ignores search and date range", () => expect(activeFilterCount(f({ q: "x", range: "year" }))).toBe(0));
  it("counts each narrowing filter and a non-default sort", () => expect(activeFilterCount(f({ type: "DEBIT", min: "10", sort: "date_asc" }))).toBe(3));
});

describe("groupByDay", () => {
  it("groups consecutive rows by date and totals each day", () => {
    const g = groupByDay([t("a", "2026-12-09", -500), t("b", "2026-12-09", 200), t("c", "2026-12-08", -100)]);
    expect(g.map((x) => [x.date, x.items.length, x.netPaise])).toEqual([["2026-12-09", 2, -300], ["2026-12-08", 1, -100]]);
  });
  it("starts a new group when a date repeats later", () => {
    expect(groupByDay([t("a", "2026-12-09", 1), t("b", "2026-12-08", 1), t("c", "2026-12-09", 1)])).toHaveLength(3);
  });
  it("handles an empty list", () => expect(groupByDay([])).toEqual([]));
});

describe("dayLabel", () => {
  it("names today and yesterday", () => {
    expect(dayLabel("2026-12-09", "2026-12-09")).toBe("Today");
    expect(dayLabel("2026-12-08", "2026-12-09")).toBe("Yesterday");
  });
  it("shows weekday and date, adding the year for another year", () => {
    expect(dayLabel("2026-12-07", "2026-12-09")).toBe("Mon, 7 Dec");
    expect(dayLabel("2025-12-07", "2026-12-09")).toContain("2025");
  });
  it("crosses a year boundary", () => expect(dayLabel("2026-12-31", "2027-01-01")).toBe("Yesterday"));
});

describe("timeOf", () => {
  it("reads wall-clock time from the stored timestamp", () => expect(timeOf("2026-12-09T21:30:00.000Z")).toBe("21:30"));
  it("is null when no time was set", () => expect(timeOf(null)).toBeNull());
});
