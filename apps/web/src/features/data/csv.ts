import { PAYMENT_METHOD_LABELS, type Account, type Category, type PaymentMethod } from "@fin/shared";
import { isNativeApp, shareFile } from "../../lib/native";

export interface CsvTxn {
  date: string;
  description: string;
  amountPaise: number;
  categoryId: string | null;
  accountId: string;
  method: PaymentMethod | null;
  tags: string[];
  note: string | null;
}

/**
 * Quote what needs quoting. Text that a spreadsheet would run as a formula (=, +, -, @) is prefixed with an
 * apostrophe, because bank descriptions come from outside.
 */
export function csvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function transactionsCsv(txns: CsvTxn[], accounts: Pick<Account, "id" | "name">[], categories: Pick<Category, "id" | "name">[]): string {
  const account = new Map(accounts.map((a) => [a.id, a.name]));
  const category = new Map(categories.map((c) => [c.id, c.name]));
  const rows = [...txns]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((t) => [
      t.date,
      csvCell(t.description),
      t.amountPaise < 0 ? "Debit" : "Credit",
      (t.amountPaise / 100).toFixed(2), // a plain number, so spreadsheets can add it up
      csvCell((t.categoryId && category.get(t.categoryId)) || ""),
      csvCell(account.get(t.accountId) ?? ""),
      t.method ? PAYMENT_METHOD_LABELS[t.method] : "",
      csvCell(t.tags.join("; ")),
      csvCell(t.note ?? ""),
    ].join(","));
  return ["Date,Description,Type,Amount (INR),Category,Account,Paid with,Tags,Note", ...rows].join("\r\n") + "\r\n";
}

export function download(filename: string, type: string, content: string) {
  // Android's web view can't save downloads, so the app opens the share sheet instead.
  if (isNativeApp()) return void shareFile(filename, content);
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
