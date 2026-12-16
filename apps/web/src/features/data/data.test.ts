import { describe, expect, it } from "vitest";
import { csvCell, transactionsCsv } from "./csv";

describe("CSV export", () => {
  it("quotes commas, quotes and new lines", () => {
    expect(csvCell('Dinner, "Goa"')).toBe('"Dinner, ""Goa"""');
    expect(csvCell("a\nb")).toBe('"a\nb"');
    expect(csvCell("plain")).toBe("plain");
  });
  it("stops text from running as a spreadsheet formula", () => {
    expect(["=1+1", "+91 99", "-x", "@cmd"].map((s) => csvCell(s)[0])).toEqual(["'", "'", "'", "'"]);
  });
  it("writes oldest first with plain signed amounts", () => {
    const base = { categoryId: "c", accountId: "a", method: "UPI" as const, tags: ["x", "y"], note: null };
    const out = transactionsCsv(
      [{ ...base, date: "2026-12-02", description: "Salary", amountPaise: 100000 }, { ...base, date: "2026-12-01", description: "Chai", amountPaise: -2050 }],
      [{ id: "a", name: "Savings" }],
      [{ id: "c", name: "Food" }],
    ).split("\r\n");
    expect(out[1]).toBe("2026-12-01,Chai,Debit,-20.50,Food,Savings,UPI,x; y,");
    expect(out[2]).toContain("Credit,1000.00");
  });
});
