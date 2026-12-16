import { describe, expect, it } from "vitest";
import type { Transaction } from "@fin/shared";
import { recentPicks } from "./recent";

const txn = (description: string, amountPaise: number) => ({ id: description, description, amountPaise }) as Transaction;

describe("recentPicks", () => {
  const items = [txn("Lunch", -16500), txn("BIGBASKET 11", -24300), txn("Salary", 8500000), txn("lunch", -12000), txn("BIGBASKET 12", -9900), txn("Auto", -6000)];

  it("keeps the newest of each, ignoring case and reference numbers", () => {
    expect(recentPicks(items, "DEBIT").map((t) => t.description)).toEqual(["Lunch", "BIGBASKET 11", "Auto"]);
  });

  it("shows only money in when adding money in", () => {
    expect(recentPicks(items, "CREDIT").map((t) => t.description)).toEqual(["Salary"]);
  });

  it("stops at the limit", () => {
    expect(recentPicks(items, "DEBIT", 2)).toHaveLength(2);
  });
});
