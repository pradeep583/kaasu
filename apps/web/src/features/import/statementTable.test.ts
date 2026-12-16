import { describe, expect, it } from "vitest";
import { readDate, statementToCsv, type Word } from "./statementTable";

// A page laid out like a typical Indian bank statement: left-aligned text, right-aligned amounts.
const left = (text: string, x: number, y: number): Word => ({ text, x, y, width: text.length * 5 });
const right = (text: string, edge: number, y: number): Word => ({ text, x: edge - text.length * 5, y, width: text.length * 5 });
const header = (y: number) => [left("Date", 30, y), left("Narration", 100, y), left("Chq./Ref.No.", 280, y), right("Withdrawal Amt.", 440, y), right("Deposit Amt.", 520, y), right("Closing Balance", 610, y)];

const page = [
  left("HDFC BANK LIMITED", 30, 800),
  left("Statement from 01/12/2026 to 31/12/2026", 30, 780),
  ...header(750),
  left("01/12/26", 30, 730), left("UPI-SWIGGY ORDER", 100, 730), left("000123456", 280, 730), right("450.00", 440, 730), right("24,550.00", 610, 730),
  left("02/12/26", 30, 710), left("NEFT SALARY ACME", 100, 710), right("85,000.00", 520, 710), right("1,09,550.00", 610, 710),
  left("TECHNOLOGIES PVT LTD", 100, 698),
  left("05/12/26", 30, 680), left('NETFLIX "PREMIUM", MONTHLY', 100, 680), right("649.00", 440, 680), right("1,08,901.00", 610, 680),
  left("This is a computer generated statement.", 30, 100),
];

describe("PDF statements", () => {
  it("rebuilds the table, keeping money out and money in in their own columns", () => {
    expect(statementToCsv([page])!.split("\n")).toEqual([
      '"Date","Narration","Chq./Ref.No.","Withdrawal Amt.","Deposit Amt.","Closing Balance"',
      '"01/12/2026","UPI-SWIGGY ORDER","000123456","450.00","","24,550.00"',
      '"02/12/2026","NEFT SALARY ACME TECHNOLOGIES PVT LTD","","","85,000.00","1,09,550.00"',
      '"05/12/2026","NETFLIX ""PREMIUM"", MONTHLY","","649.00","","1,08,901.00"',
    ]);
  });

  it("carries on across pages, with or without a repeated heading", () => {
    const second = [left("06/12/26", 30, 730), left("ATM CASH", 100, 730), right("2,000.00", 440, 730)];
    const third = [...header(750), left("07/12/26", 30, 730), left("RENT", 100, 730), right("18,000.00", 440, 730)];
    expect(statementToCsv([page, second, third])!.split("\n")).toHaveLength(6);
  });

  it("gives up on a page with no transaction table", () => {
    expect(statementToCsv([[left("Dear customer, your KYC is due.", 30, 700)]])).toBeNull();
  });

  it("reads the date styles banks use", () => {
    for (const d of ["01/12/2026", "1-12-26", "01 Dec 2026", "01-Dec-26", "01 December 2026", "2026-12-01"]) expect(readDate(d), d).toBe("01/12/2026");
    for (const d of ["450.00", "31/13/2026", "Opening", ""]) expect(readDate(d), d).toBeNull();
  });
});
