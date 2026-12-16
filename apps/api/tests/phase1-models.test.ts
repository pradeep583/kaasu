import { describe, expect, it } from "vitest";
import {
  CADENCE_PER_YEAR, goalInputSchema, iouInputSchema, signedAmount, subscriptionInputSchema, transactionEntrySchema,
} from "@fin/shared";

describe("transaction entry", () => {
  const base = { accountId: "a1", type: "DEBIT", amountPaise: 49900, description: "Swiggy order", date: "2026-12-09" } as const;

  it("accepts a full entry and defaults tags", () => {
    const r = transactionEntrySchema.parse({ ...base, method: "UPI", time: "21:30" });
    expect(r.tags).toEqual([]);
  });
  it("rejects zero or negative amounts, since type decides the sign", () => {
    expect(transactionEntrySchema.safeParse({ ...base, amountPaise: 0 }).success).toBe(false);
    expect(transactionEntrySchema.safeParse({ ...base, amountPaise: -5 }).success).toBe(false);
  });
  it("rejects an unknown payment method and a bad date", () => {
    expect(transactionEntrySchema.safeParse({ ...base, method: "CHEQUE" }).success).toBe(false);
    expect(transactionEntrySchema.safeParse({ ...base, date: "09/12/2026" }).success).toBe(false);
  });
  it("stores debits negative and credits positive", () => {
    expect(signedAmount("DEBIT", 500)).toBe(-500);
    expect(signedAmount("CREDIT", 500)).toBe(500);
    expect(signedAmount("DEBIT", -500)).toBe(-500);
  });
});

describe("subscription input", () => {
  const sub = { name: "Netflix", amountPaise: 79900, cadence: "MONTHLY", nextDate: "2027-01-03" } as const;
  it("defaults status to ACTIVE", () => {
    expect(subscriptionInputSchema.parse(sub).status).toBe("ACTIVE");
  });
  it("supports every billing cycle in the brief", () => {
    for (const cadence of ["DAILY", "WEEKLY", "MONTHLY", "QUARTERLY", "HALF_YEARLY", "YEARLY"] as const) {
      expect(subscriptionInputSchema.safeParse({ ...sub, cadence }).success).toBe(true);
    }
    expect(subscriptionInputSchema.safeParse({ ...sub, cadence: "HOURLY" }).success).toBe(false);
  });
  it("limits reminders to 30 days and names are required", () => {
    expect(subscriptionInputSchema.safeParse({ ...sub, reminderDays: 31 }).success).toBe(false);
    expect(subscriptionInputSchema.safeParse({ ...sub, name: "  " }).success).toBe(false);
  });
  it("turns any cadence into a yearly cost", () => {
    expect(79900 * CADENCE_PER_YEAR.MONTHLY).toBe(958800);
    expect(CADENCE_PER_YEAR.QUARTERLY).toBe(4);
  });
});

describe("goals and IOUs", () => {
  it("requires a positive goal target and defaults saved to zero", () => {
    expect(goalInputSchema.safeParse({ name: "Trip", targetPaise: 0 }).success).toBe(false);
    expect(goalInputSchema.parse({ name: "Trip", targetPaise: 5000000 }).savedPaise).toBe(0);
  });
  it("tracks who owes whom", () => {
    const iou = iouInputSchema.parse({ counterparty: "Ravi", direction: "OWED_TO_ME", amountPaise: 150000 });
    expect(iou.settledPaise).toBe(0);
    expect(iouInputSchema.safeParse({ counterparty: "Ravi", direction: "SIDEWAYS", amountPaise: 1 }).success).toBe(false);
  });
});
