import { describe, expect, it } from "vitest";
import { applyMapping, parseAmount, parseCsvText, parseDate, withDedupeHashes } from "../src/services/importer/csv";
import { normalizeMerchant } from "../src/services/merchant";
import { categorize } from "../src/services/categorizer";
import { detectSubscriptions } from "../src/services/recurring";
import { previousMonths, suggestBudgets } from "../src/services/budgets";

import { summarizeHoldings } from "../src/services/investments";
import { requireAuth, signSession, wantsToken, HttpError } from "../src/middleware/common";

describe("requireAuth", () => {
  const run = (req: Record<string, unknown>) => {
    let err: unknown = "not called";
    requireAuth(req as never, {} as never, (e?: unknown) => { err = e; });
    return { err, req };
  };
  it("accepts a bearer token (mobile) and a cookie (web)", () => {
    const token = signSession("user-1");
    const a = run({ headers: { authorization: `Bearer ${token}` }, cookies: {} });
    expect(a.err).toBeUndefined();
    expect((a.req as { userId?: string }).userId).toBe("user-1");
    const b = run({ headers: {}, cookies: { fin_session: token } });
    expect(b.err).toBeUndefined();
  });
  it("rejects missing, malformed and forged tokens with 401", () => {
    for (const req of [{ headers: {}, cookies: {} }, { headers: { authorization: "Bearer " }, cookies: {} }, { headers: { authorization: "Bearer not-a-jwt" }, cookies: {} }]) {
      const { err } = run(req);
      expect(err).toBeInstanceOf(HttpError);
      expect((err as HttpError).status).toBe(401);
    }
  });
  it("only returns a body token to clients that ask for one", () => {
    expect(wantsToken({ headers: { "x-client": "mobile" } } as never)).toBe(true);
    expect(wantsToken({ headers: {} } as never)).toBe(false);
  });
});
import { buildNetWorth, monthsEndingAt } from "../src/services/networth";

describe("buildNetWorth", () => {
  const d = (s: string) => new Date(s + "T00:00:00Z");
  const accounts = [
    { id: "a", name: "Savings", type: "BANK", openingBalancePaise: 100000 },
    { id: "c", name: "Card", type: "CREDIT_CARD", openingBalancePaise: 0 },
  ];
  it("adds accounts and holdings, and treats negative balances as liabilities", () => {
    const n = buildNetWorth(
      accounts,
      [
        { accountId: "a", date: d("2026-10-05"), amountPaise: 50000 },
        { accountId: "c", date: d("2026-11-10"), amountPaise: -30000 },
        { accountId: "a", date: d("2026-12-02"), amountPaise: -20000 },
      ],
      500000,
      d("2026-12-09"),
    );
    expect(n.liabilitiesPaise).toBe(30000);
    expect(n.assetsPaise).toBe(130000 + 500000);
    expect(n.netWorthPaise).toBe(600000);
    expect(n.history.at(-1)).toEqual({ month: "2026-12", balancePaise: 100000 });
    expect(n.history.at(-2)?.balancePaise).toBe(120000);
    expect(n.accountChangePaise).toBe(-20000);
  });
  it("carries earlier movement into the first chart month and handles no data", () => {
    const n = buildNetWorth(accounts, [{ accountId: "a", date: d("2020-01-01"), amountPaise: 1000 }], 0, d("2026-12-09"), 3);
    expect(n.history.map((h) => h.balancePaise)).toEqual([101000, 101000, 101000]);
    expect(buildNetWorth([], [], 0, d("2026-12-09")).netWorthPaise).toBe(0);
  });
  it("lists months across a year boundary", () => {
    expect(monthsEndingAt("2026-02", 4)).toEqual(["2025-11", "2025-12", "2026-01", "2026-02"]);
  });
});

describe("summarizeHoldings", () => {
  it("totals value, gain and allocation that adds to 100", () => {
    const s = summarizeHoldings([
      { assetClass: "EQUITY", investedPaise: 100000, currentValuePaise: 130000 },
      { assetClass: "MUTUAL_FUND", investedPaise: 100000, currentValuePaise: 100000 },
      { assetClass: "GOLD", investedPaise: 100000, currentValuePaise: 70000 },
      { assetClass: "EQUITY", investedPaise: 0, currentValuePaise: 0 },
    ]);
    expect(s.investedPaise).toBe(300000);
    expect(s.currentValuePaise).toBe(300000);
    expect(s.gainPaise).toBe(0);
    expect(s.allocation.reduce((a, x) => a + x.pct, 0)).toBe(100);
    expect(s.allocation[0].assetClass).toBe("EQUITY");
  });
  it("handles an empty portfolio and zero cost", () => {
    expect(summarizeHoldings([])).toMatchObject({ currentValuePaise: 0, gainPct: null, allocation: [] });
    expect(summarizeHoldings([{ assetClass: "OTHER", investedPaise: 0, currentValuePaise: 500 }]).gainPct).toBeNull();
  });
  it("rounds thirds to exactly 100", () => {
    const h = ["EQUITY", "GOLD", "CRYPTO"].map((assetClass) => ({ assetClass, investedPaise: 1, currentValuePaise: 100 }));
    expect(summarizeHoldings(h).allocation.map((a) => a.pct).sort()).toEqual([33, 33, 34]);
  });
});

describe("parseAmount", () => {
  it("handles Indian grouping, parentheses and Dr/Cr", () => {
    expect(parseAmount("1,23,456.78")).toBe(12345678);
    expect(parseAmount("(500.00)")).toBe(-50000);
    expect(parseAmount("₹ 250 Dr")).toBe(-25000);
    expect(parseAmount("250Cr")).toBe(25000);
    expect(parseAmount("-99.5")).toBe(-9950);
    expect(parseAmount("")).toBeNull();
    expect(parseAmount("abc")).toBeNull();
  });
});

describe("parseDate", () => {
  it("parses DD/MM/YYYY and rejects impossible dates", () => {
    expect(parseDate("05/03/2025", "DD/MM/YYYY")).toBe("2025-03-05");
    expect(parseDate("31/02/2025", "DD/MM/YYYY")).toBeNull();
    expect(parseDate("2025-03-05", "YYYY-MM-DD")).toBe("2025-03-05");
    expect(parseDate("05-Mar-2025", "DD-Mon-YYYY")).toBe("2025-03-05");
    expect(parseDate("03/05/2025", "MM/DD/YYYY")).toBe("2025-03-05");
  });
});

describe("normalizeMerchant", () => {
  it("strips payment-rail noise and references", () => {
    expect(normalizeMerchant("UPI/402917733/NETFLIX COM/okhdfc")).toBe("NETFLIX OKHDFC");
    expect(normalizeMerchant("POS 451212 SWIGGY BANGALORE")).toBe("SWIGGY BANGALORE");
  });
});

describe("csv import", () => {
  const csv = `Date,Narration,Withdrawal,Deposit
01/03/2025,UPI/111111/NETFLIX COM,649.00,
02/03/2025,SALARY ACME,,"85,000.00"
bad,oops,1,
`;
  it("maps debit/credit columns and reports bad lines", () => {
    const { records } = parseCsvText(csv);
    const { rows, errors } = applyMapping(records, {
      date: "Date",
      description: "Narration",
      debit: "Withdrawal",
      credit: "Deposit",
      dateFormat: "DD/MM/YYYY",
    });
    expect(rows).toHaveLength(2);
    expect(rows[0].amountPaise).toBe(-64900);
    expect(rows[1].amountPaise).toBe(8500000);
    expect(errors).toHaveLength(1);
  });

  it("dedupe hashes are stable across imports and keep genuine duplicates", () => {
    const row = { date: "2025-03-01", description: "Coffee", merchant: "COFFEE", amountPaise: -15000 };
    const a = withDedupeHashes("acc1", [row, row]);
    const b = withDedupeHashes("acc1", [row, row]);
    expect(a[0].dedupeHash).not.toBe(a[1].dedupeHash);
    expect(a.map((r) => r.dedupeHash)).toEqual(b.map((r) => r.dedupeHash));
    expect(withDedupeHashes("acc2", [row])[0].dedupeHash).not.toBe(a[0].dedupeHash);
  });
});

describe("categorize", () => {
  const rules = [
    { match: "swiggy", categoryId: "food", priority: 1 },
    { match: "swiggy instamart", categoryId: "groceries", priority: 5 },
  ];
  it("prefers higher-priority rules, then memory, then none", () => {
    expect(categorize({ merchant: "SWIGGY INSTAMART", description: "x" }, rules, new Map()).categoryId).toBe("groceries");
    expect(categorize({ merchant: "SWIGGY", description: "x" }, rules, new Map()).source).toBe("rule");
    expect(categorize({ merchant: "UBER", description: "x" }, rules, new Map([["UBER", "transport"]]))).toEqual({
      categoryId: "transport",
      source: "memory",
    });
    expect(categorize({ merchant: "NEW", description: "x" }, rules, new Map()).categoryId).toBeNull();
  });
});

describe("detectSubscriptions", () => {
  const monthly = (merchant: string, amounts: number[], startMonth = 1) =>
    amounts.map((a, i) => ({
      date: `2025-${String(startMonth + i).padStart(2, "0")}-05`,
      merchant,
      amountPaise: -a,
    }));

  it("finds a monthly subscription and flags a price change", () => {
    const txns = [...monthly("NETFLIX", [64900, 64900, 64900, 79900]), { date: "2025-02-10", merchant: "COFFEE", amountPaise: -15000 }];
    const subs = detectSubscriptions(txns, "2025-04-20");
    expect(subs).toHaveLength(1);
    expect(subs[0]).toMatchObject({ merchant: "NETFLIX", cadence: "MONTHLY", priceChanged: true, previousAmountPaise: 64900, nextDate: "2025-05-05" });
    expect(subs[0].annualCostPaise).toBe(79900 * 12);
  });

  it("ignores variable monthly spending such as groceries or food delivery", () => {
    const txns = [
      ...monthly("BIGBASKET", [420000, 435000, 450000, 465000]),
      ...monthly("SWIGGY", [95000, 103000, 88000, 121000]),
    ];
    expect(detectSubscriptions(txns, "2025-04-20")).toHaveLength(0);
  });

  it("does not flag a price change from only two different amounts", () => {
    expect(detectSubscriptions(monthly("APP", [10000, 20000]), "2025-03-10")).toHaveLength(0);
  });

  it("ignores lapsed subscriptions and one-off purchases", () => {
    const txns = monthly("OLDGYM", [100000, 100000, 100000]);
    expect(detectSubscriptions(txns, "2025-12-01")).toHaveLength(0);
  });

  it("detects yearly renewals", () => {
    const txns = [
      { date: "2023-06-01", merchant: "ANTIVIRUS", amountPaise: -120000 },
      { date: "2024-06-01", merchant: "ANTIVIRUS", amountPaise: -120000 },
    ];
    const subs = detectSubscriptions(txns, "2025-05-01");
    expect(subs[0]).toMatchObject({ cadence: "YEARLY", nextDate: "2025-06-01", monthlyCostPaise: 10000 });
  });
});

describe("suggestBudgets", () => {
  it("uses the median of previous months, rounded up to Rs 100", () => {
    const months = previousMonths("2025-04", 3);
    expect(months).toEqual(["2025-03", "2025-02", "2025-01"]);
    const rows = [
      { categoryId: "food", month: "2025-03", spentPaise: 520000 },
      { categoryId: "food", month: "2025-02", spentPaise: 480000 },
      { categoryId: "food", month: "2025-01", spentPaise: 900000 },
      { categoryId: "rare", month: "2025-01", spentPaise: 50000 },
    ];
    const s = suggestBudgets(rows, months);
    expect(s.get("food")).toBe(520000);
    expect(s.has("rare")).toBe(false); // median is 0 -> no suggestion
  });
});
