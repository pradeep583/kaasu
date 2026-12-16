import { describe, expect, it } from "vitest";
import { DEFAULT_CATEGORIES, signedAmount, transactionEditSchema, transactionEntrySchema, transactionRestoreSchema } from "@fin/shared";
import { needsReviewFor, suggestCategory } from "../src/services/categorizer";
import { matchKeyword } from "../src/services/keywords";
import { dueOccurrences, isFinished } from "../src/services/recurringTx";

const ids = new Map(DEFAULT_CATEGORIES.map((c) => [c.name, `id-${c.name}`]));
const suggest = (description: string, amountPaise = -50000, rules: { match: string; categoryId: string; priority: number }[] = [], memory = new Map<string, string>()) =>
  suggestCategory({ description, merchant: description.toUpperCase(), amountPaise }, rules, memory, ids);

describe("default categories", () => {
  it("covers every category in the brief", () => {
    const names = new Set(DEFAULT_CATEGORIES.map((c) => c.name));
    for (const n of ["Food Delivery", "Chai & Snacks", "Fuel", "Internet & Recharge", "Clothing", "Gadgets", "Gaming", "Gym & Fitness", "Trips with Friends", "Party & Nightlife", "Personal Care", "Laundry", "Gifts", "Family Support", "Savings", "EMI & Loans", "Insurance", "Freelance Income", "Pocket Money", "Refunds"]) {
      expect(names.has(n), n).toBe(true);
    }
    expect(names.size).toBe(DEFAULT_CATEGORIES.length); // no duplicates
  });
  it("keeps the original 16 names so existing data still matches", () => {
    const names = new Set(DEFAULT_CATEGORIES.map((c) => c.name));
    for (const n of ["Salary", "Other Income", "Groceries", "Food & Dining", "Transport", "Rent & Housing", "Utilities & Bills", "Subscriptions", "Shopping", "Health", "Entertainment", "Travel", "Education", "Investments", "Transfers", "Other"]) expect(names.has(n), n).toBe(true);
  });
  it("marks only income categories as income", () => {
    expect(DEFAULT_CATEGORIES.filter((c) => c.isIncome).map((c) => c.name).sort()).toEqual(["Freelance Income", "Other Income", "Pocket Money", "Refunds", "Salary"]);
  });
});

describe("keyword engine", () => {
  it("knows the examples from the brief", () => {
    expect(matchKeyword("UPI/SWIGGY ORDER 4412")?.category).toBe("Food Delivery");
    expect(matchKeyword("UBER INDIA TRIP")?.category).toBe("Transport");
  });
  it("reads noisy statement text", () => {
    expect(matchKeyword("POS 4512 BIGBASKET BANGALORE")?.category).toBe("Groceries");
    expect(matchKeyword("NACH DR NETFLIX COM")?.category).toBe("Subscriptions");
    expect(matchKeyword("UPI/zepto/okhdfc")?.category).toBe("Groceries");
  });
  it("matches whole words, not fragments", () => {
    expect(matchKeyword("ABOLA TRADERS")).toBeNull(); // "ola" inside another word
    expect(matchKeyword("SUPERUBERIFIC")).toBeNull();
  });
  it("scores a brand above a common word", () => {
    expect(matchKeyword("zomato")!.confidence).toBeGreaterThan(matchKeyword("chai")!.confidence);
  });
  it("respects money direction", () => {
    expect(matchKeyword("SALARY FOR NOV", 8500000)?.category).toBe("Salary");
    expect(matchKeyword("SALARY ADVANCE REPAID", -100000)).toBeNull(); // a debit is not income
    expect(matchKeyword("AMAZON REFUND", 49900)?.category).toBe("Refunds");
  });
  it("returns nothing for an unknown merchant", () => {
    expect(matchKeyword("RAVI KUMAR")).toBeNull();
  });
  it("prefers the longer, more specific match", () => {
    expect(matchKeyword("AMAZON PRIME VIDEO")?.category).toBe("Subscriptions");
  });
});

describe("suggestCategory", () => {
  it("trusts a rule most, then memory", () => {
    const rule = { match: "swiggy", categoryId: "my-cat", priority: 1 };
    expect(suggest("SWIGGY", -1, [rule])).toMatchObject({ categoryId: "my-cat", source: "RULE", confidence: 95 });
    expect(suggest("SWIGGY", -1, [], new Map([["SWIGGY", "mem-cat"]]))).toMatchObject({ categoryId: "mem-cat", source: "MEMORY", confidence: 90 });
  });
  it("trusts what you taught for the same brand over a built-in keyword", () => {
    const mem = new Map([["SWIGGY ORDER", "mine"]]);
    expect(suggestCategory({ description: "Swiggy dinner", merchant: "SWIGGY DINNER", amountPaise: -1 }, [], mem, ids)).toMatchObject({ categoryId: "mine", source: "MEMORY", confidence: 80 });
  });
  it("does not guess when what you taught for a brand disagrees with itself", () => {
    const mem = new Map([["SWIGGY ORDER", "a"], ["SWIGGY ONE", "b"]]);
    expect(suggestCategory({ description: "Swiggy dinner", merchant: "SWIGGY DINNER", amountPaise: -1 }, [], mem, ids).source).toBe("KEYWORD");
  });
  it("ignores very short first words, which are too generic to be a brand", () => {
    const mem = new Map([["AB TRADERS", "a"]]);
    expect(suggestCategory({ description: "ab cafe", merchant: "AB CAFE", amountPaise: -1 }, [], mem, ids).source).not.toBe("MEMORY");
  });
  it("falls back to a keyword guess with its own confidence", () => {
    const s = suggest("ZOMATO ORDER");
    expect(s).toMatchObject({ categoryId: "id-Food Delivery", source: "KEYWORD" });
    expect(s.confidence).toBeGreaterThanOrEqual(60);
    expect(s.confidence).toBeLessThan(90);
  });
  it("gives nothing when nothing matches or the category is missing for this user", () => {
    expect(suggest("RAVI KUMAR")).toEqual({ categoryId: null, source: null, confidence: 0 });
    expect(suggestCategory({ description: "swiggy", merchant: "SWIGGY", amountPaise: -1 }, [], new Map(), new Map())).toMatchObject({ categoryId: null, source: null });
  });
  it("only trusted sources skip the review inbox", () => {
    expect(needsReviewFor(suggest("SWIGGY", -1, [{ match: "swiggy", categoryId: "x", priority: 0 }]))).toBe(false);
    expect(needsReviewFor(suggest("ZOMATO"))).toBe(true);
    expect(needsReviewFor(suggest("RAVI KUMAR"))).toBe(true);
  });
});

describe("recurring transactions", () => {
  it("lists every due date up to today and the next one after", () => {
    expect(dueOccurrences("2026-10-05", "MONTHLY", null, "2026-12-09")).toEqual({ dates: ["2026-10-05", "2026-11-05", "2026-12-05"], nextDate: "2027-01-05" });
  });
  it("returns nothing when the next date is in the future", () => {
    expect(dueOccurrences("2026-12-20", "MONTHLY", null, "2026-12-09")).toEqual({ dates: [], nextDate: "2026-12-20" });
  });
  it("includes today", () => {
    expect(dueOccurrences("2026-12-09", "WEEKLY", null, "2026-12-09").dates).toEqual(["2026-12-09"]);
  });
  it("stops at the end date", () => {
    const r = dueOccurrences("2026-10-05", "MONTHLY", "2026-11-30", "2026-12-09");
    expect(r.dates).toEqual(["2026-10-05", "2026-11-05"]);
    expect(isFinished(r.nextDate, "2026-11-30")).toBe(true);
  });
  it("caps a long-neglected template", () => {
    expect(dueOccurrences("2015-01-01", "WEEKLY", null, "2026-12-09").dates).toHaveLength(60);
  });
  it("clamps month ends", () => {
    expect(dueOccurrences("2026-01-31", "MONTHLY", null, "2026-03-31").dates).toEqual(["2026-01-31", "2026-02-28", "2026-03-28"]);
  });
  it("a template with no end date is never finished", () => expect(isFinished("2099-01-01", null)).toBe(false));
});

describe("transaction schemas", () => {
  const base = { accountId: "a", type: "DEBIT", amountPaise: 1000, description: "Chai", date: "2026-12-09" } as const;
  it("accepts a repeat rule", () => {
    expect(transactionEntrySchema.safeParse({ ...base, repeat: { cadence: "MONTHLY" } }).success).toBe(true);
    expect(transactionEntrySchema.safeParse({ ...base, repeat: { cadence: "HOURLY" } }).success).toBe(false);
  });
  it("limits tags", () => {
    expect(transactionEntrySchema.safeParse({ ...base, tags: Array(11).fill("x") }).success).toBe(false);
  });
  it("edit allows partial updates and nulling optional fields", () => {
    expect(transactionEditSchema.safeParse({ note: null, method: null, time: null }).success).toBe(true);
    expect(transactionEditSchema.safeParse({ amountPaise: 0 }).success).toBe(false);
    expect(transactionEditSchema.safeParse({}).success).toBe(true);
  });
  it("flips the sign when the type changes", () => {
    expect(signedAmount("CREDIT", 500)).toBe(500);
    expect(signedAmount("DEBIT", 500)).toBe(-500);
  });
  it("restore needs the whole row", () => {
    expect(transactionRestoreSchema.safeParse({ id: "x" }).success).toBe(false);
  });
});
