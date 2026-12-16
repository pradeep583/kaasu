import { describe, expect, it } from "vitest";
import {
  MAX_PAISE, accountSchema, budgetUpsertSchema, categoryPatchSchema, goalPatchSchema, iouCreateSchema, subscriptionPatchSchema, transactionEntrySchema,
} from "@fin/shared";

const entry = { accountId: "a", type: "DEBIT", amountPaise: 100, description: "x", date: "2026-02-28" };

describe("input rules", () => {
  it("accepts amounts far above the old ₹2.1 crore ceiling, up to the limit", () => {
    expect(transactionEntrySchema.safeParse({ ...entry, amountPaise: 3_000_000_000 }).success).toBe(true);
    expect(transactionEntrySchema.safeParse({ ...entry, amountPaise: MAX_PAISE }).success).toBe(true);
    expect(transactionEntrySchema.safeParse({ ...entry, amountPaise: MAX_PAISE + 1 }).success).toBe(false);
  });

  it("rejects dates and months that don't exist", () => {
    for (const date of ["2026-02-31", "2026-13-01", "2026-00-10", "2027-02-29"]) expect(transactionEntrySchema.safeParse({ ...entry, date }).success, date).toBe(false);
    expect(transactionEntrySchema.safeParse({ ...entry, date: "2028-02-29" }).success).toBe(true);
    expect(budgetUpsertSchema.safeParse({ categoryId: "c", month: "2026-99", limitPaise: 1 }).success).toBe(false);
    expect(budgetUpsertSchema.safeParse({ categoryId: "c", month: "2026-12", limitPaise: 1 }).success).toBe(true);
  });

  it("rejects a blank account name", () => {
    expect(accountSchema.safeParse({ name: "   ", type: "BANK" }).success).toBe(false);
  });

  it("rejects more paid back than was lent", () => {
    const loan = { counterparty: "Asha", direction: "OWED_TO_ME", amountPaise: 5000 };
    expect(iouCreateSchema.safeParse({ ...loan, settledPaise: 9000 }).success).toBe(false);
    expect(iouCreateSchema.safeParse({ ...loan, settledPaise: 5000 }).success).toBe(true);
  });

  it("changes only what a partial update sends", () => {
    expect(subscriptionPatchSchema.parse({ amountPaise: 100 })).toEqual({ amountPaise: 100 });
    expect(categoryPatchSchema.parse({ hidden: true })).toEqual({ hidden: true });
    expect(goalPatchSchema.parse({ name: "Trip" })).toEqual({ name: "Trip" });
  });
});
