import { describe, expect, it } from "vitest";
import type { Category, Transaction } from "@fin/shared";
import { buildPdf } from "./pdfFile";
import { buildStatement, rupees } from "./statement";

const txn = (p: Partial<Transaction>) => ({ id: "x", date: "2026-12-01", description: "Tea", amountPaise: -1000, categoryId: "food", tags: [], note: null, ...p }) as Transaction;
const categories = [{ id: "food", name: "Food" }, { id: "move", name: "Transfers" }, { id: "pay", name: "Salary" }] as Category[];

describe("PDF statement", () => {
  it("totals income and expense, leaving out goals and transfers", () => {
    const s = buildStatement([
      txn({}),
      txn({ amountPaise: 500_000, categoryId: "pay" }),
      txn({ amountPaise: -200_000, categoryId: "move" }),
      txn({ amountPaise: -300_000, categoryId: null, sourceType: "GOAL" }),
    ], categories, "2026-12-01", "2026-12-31", "");
    expect([s.incomePaise, s.expensePaise, s.rows.length]).toEqual([500_000, 1000, 4]);
    expect(s.spentBy).toEqual([["Food", 1000]]);
  });

  it("writes rupees with Indian grouping", () => {
    expect(rupees(-12_345_650)).toBe("−₹1,23,456.50");
  });

  it("makes a PDF whose index points at its objects", () => {
    const text = new TextDecoder("latin1").decode(buildPdf([{ jpeg: new Uint8Array([255, 216, 255, 217]), width: 1, height: 1 }]));
    expect(text.startsWith("%PDF-1.4")).toBe(true);
    expect(text.trimEnd().endsWith("%%EOF")).toBe(true);
    const offset = Number(text.match(/startxref\n(\d+)/)![1]);
    expect(text.slice(offset, offset + 4)).toBe("xref");
    const first = Number(text.match(/65535 f \n(\d{10})/)![1]);
    expect(text.slice(first, first + 7)).toBe("1 0 obj");
  });
});
