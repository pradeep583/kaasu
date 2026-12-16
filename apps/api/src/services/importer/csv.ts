import { createHash } from "node:crypto";
import { parse } from "csv-parse/sync";
import { MAX_PAISE, TOO_BIG, type ColumnMapping } from "@fin/shared";
import { normalizeMerchant } from "../merchant";

export interface ParsedCsv {
  headers: string[];
  records: Record<string, string>[];
}

export function parseCsvText(text: string): ParsedCsv {
  const records = parse(text.replace(/^﻿/, ""), {
    columns: (h: string[]) => h.map((x) => x.trim()),
    skip_empty_lines: true,
    relax_column_count: true,
    trim: true,
  }) as Record<string, string>[];
  const headers = records.length ? Object.keys(records[0]) : [];
  return { headers, records };
}

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

function validYMD(y: number, m: number, d: number): string | null {
  if (m < 1 || m > 12 || d < 1 || d > 31 || y < 1990 || y > 2100) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export function parseDate(raw: string, format: ColumnMapping["dateFormat"]): string | null {
  const s = raw.trim();
  if (!s) return null;
  const parts = s.split(/[\/\-\s.]+/);
  if (parts.length < 3) return null;
  const [a, b, c] = parts;
  switch (format) {
    case "DD/MM/YYYY":
    case "DD-MM-YYYY":
      return validYMD(Number(c.slice(0, 4)) < 100 ? 2000 + Number(c) : Number(c.slice(0, 4)), Number(b), Number(a));
    case "MM/DD/YYYY":
      return validYMD(Number(c.slice(0, 4)), Number(a), Number(b));
    case "YYYY-MM-DD":
      return validYMD(Number(a), Number(b), Number(c.slice(0, 2)));
    case "DD-Mon-YYYY": {
      const mi = MONTHS.indexOf(b.slice(0, 3).toUpperCase());
      return mi < 0 ? null : validYMD(Number(c.slice(0, 4)), mi + 1, Number(a));
    }
  }
}

/** Parse "1,23,456.78", "(500.00)", "₹ 250 Dr", "250 Cr" into signed paise. Dr = out (negative). */
export function parseAmount(raw: string | undefined): number | null {
  if (raw === undefined) return null;
  let s = raw.trim();
  if (!s) return null;
  let negative = false;
  if (/^\(.*\)$/.test(s)) {
    negative = true;
    s = s.slice(1, -1);
  }
  if (/dr\.?$/i.test(s)) negative = true;
  s = s.replace(/(dr|cr)\.?$/i, "");
  if (s.trim().startsWith("-")) negative = true;
  s = s.replace(/[^0-9.]/g, "");
  if (!s || s === ".") return null;
  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  const paise = Math.round(n * 100);
  return negative ? -paise : paise;
}

export interface NormalizedRow {
  date: string;
  description: string;
  merchant: string;
  amountPaise: number;
}

export function applyMapping(records: Record<string, string>[], mapping: ColumnMapping) {
  const rows: NormalizedRow[] = [];
  const errors: string[] = [];
  records.forEach((rec, i) => {
    const line = i + 2; // header is line 1
    const date = parseDate(rec[mapping.date] ?? "", mapping.dateFormat);
    const description = (rec[mapping.description] ?? "").trim();
    if (!date) return void errors.push(`Line ${line}: could not read date "${rec[mapping.date] ?? ""}"`);
    if (!description) return void errors.push(`Line ${line}: missing description`);
    let amount: number | null = null;
    if (mapping.amount) {
      amount = parseAmount(rec[mapping.amount]);
    } else {
      const debit = parseAmount(mapping.debit ? rec[mapping.debit] : undefined);
      const credit = parseAmount(mapping.credit ? rec[mapping.credit] : undefined);
      if (debit !== null || credit !== null) amount = Math.abs(credit ?? 0) - Math.abs(debit ?? 0);
    }
    if (amount === null || amount === 0) return void errors.push(`Line ${line}: could not read amount`);
    if (Math.abs(amount) > MAX_PAISE) return void errors.push(`Line ${line}: ${TOO_BIG}`);
    rows.push({ date, description, merchant: normalizeMerchant(description), amountPaise: amount });
  });
  return { rows, errors };
}

/**
 * Stable hash per row. The Nth identical row in a file gets occurrence N, so two real
 * identical purchases on one day are both kept, while re-importing the same file is a no-op.
 */
export function withDedupeHashes<T extends NormalizedRow>(accountId: string, rows: T[]): (T & { dedupeHash: string })[] {
  const seen = new Map<string, number>();
  return rows.map((r) => {
    const base = `${accountId}|${r.date}|${r.amountPaise}|${r.description.toLowerCase().replace(/\s+/g, " ")}`;
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return { ...r, dedupeHash: createHash("sha256").update(`${base}|${n}`).digest("hex").slice(0, 32) };
  });
}
