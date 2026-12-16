import { describe, expect, it } from "vitest";
import { loanInputSchema, loanStatus, monthlyEmi } from "@fin/shared";

// ₹5,00,000 at 9% for 60 months: banks quote an EMI of ₹10,379.18.
const loan = { principalPaise: 50_000_000, annualRatePct: 9, months: 60, firstPaymentDate: "2026-01-05", emiPaise: 1_037_918 };

describe("loans", () => {
  it("works out the same EMI a bank does", () => {
    expect(monthlyEmi(50_000_000, 9, 60)).toBe(1_037_918);
  });

  it("splits a no-cost EMI evenly", () => {
    expect(monthlyEmi(1_200_000, 0, 12)).toBe(100_000);
  });

  it("owes the whole amount before the first payment", () => {
    const s = loanStatus(loan, "2026-01-01");
    expect(s).toMatchObject({ outstandingPaise: 50_000_000, paidCount: 0, remainingCount: 60, nextDate: "2026-01-05", endDate: "2030-12-05" });
  });

  it("counts a payment due today as still to come", () => {
    expect(loanStatus(loan, "2026-02-05")).toMatchObject({ paidCount: 1, nextDate: "2026-02-05" });
  });

  it("pays interest first, then principal", () => {
    // First month: 3,750 interest, so 6,629.18 comes off the loan.
    expect(loanStatus(loan, "2026-01-06").outstandingPaise).toBe(50_000_000 - (1_037_918 - 375_000));
  });

  it("ends at exactly zero", () => {
    expect(loanStatus(loan, "2031-01-01")).toMatchObject({ outstandingPaise: 0, remainingCount: 0, paidCount: 60, nextDate: null });
  });

  it("keeps the payment date at month end", () => {
    const s = loanStatus({ ...loan, firstPaymentDate: "2026-01-31" }, "2026-02-01");
    expect(s.nextDate).toBe("2026-02-28");
  });

  it("rejects a payment that never gets ahead of the interest", () => {
    const input = { name: "x", principalPaise: 50_000_000, annualRatePct: 12, months: 60, firstPaymentDate: "2026-01-05" };
    expect(loanInputSchema.safeParse({ ...input, emiPaise: 400_000 }).success).toBe(false);
    expect(loanInputSchema.safeParse(input).success).toBe(true);
  });
});
