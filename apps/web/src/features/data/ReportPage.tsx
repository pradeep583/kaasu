import { useState } from "react";
import { Link } from "react-router-dom";
import { Printer } from "lucide-react";
import { formatINR, type AnalyticsSummary, type Category, type Transaction } from "@fin/shared";
import { useApi } from "../../lib/api";
import { localToday } from "../../lib/format";
import { isNativeApp } from "../../lib/native";
import { Skeleton } from "../../components/Skeleton";
import { longMonth, signedINR } from "../analytics/chart-math";
import { MonthField } from "../../components/DateField";
import { PdfDownload } from "./PdfDownload";
import { SourceBadge } from "../links/SourceBadge";

/** A plain monthly statement on screen; the PDF download is made from the same transactions. */
export function ReportPage() {
  const today = localToday();
  const [month, setMonth] = useState(today.slice(0, 7));
  const summary = useApi<AnalyticsSummary>(`/analytics/summary?month=${month}&today=${today}`);
  const txns = useApi<Transaction[]>(`/transactions?month=${month}`);
  const categories = useApi<Category[]>("/categories");
  const s = summary.data;
  const name = (id: string | null) => categories.data?.find((c) => c.id === id)?.name ?? "";

  return (
    <div className="report">
      <div className="row no-print">
        <MonthField value={month} max={today.slice(0, 7)} onChange={(e) => e.target.value && setMonth(e.target.value)} aria-label="Report month" />
        <PdfDownload className="primary" />
        {!isNativeApp() && <button onClick={() => window.print()} disabled={!s || !txns.data}><Printer size={16} aria-hidden />Print</button>}
        <Link to="/settings/data">Back to Settings</Link>
      </div>
      <h1>Kaasu report: {longMonth(month)}</h1>
      {!s || !txns.data ? (
        summary.error || txns.error ? <p className="error" role="alert">{summary.error ?? txns.error}</p> : <Skeleton h={200} />
      ) : (
        <div className="sheet">
          <table>
            <tbody>
              <tr><th scope="row">Money in</th><td>{formatINR(s.incomePaise)}</td></tr>
              <tr><th scope="row">Money out</th><td>{formatINR(s.expensePaise)}</td></tr>
              <tr><th scope="row">Left over</th><td>{signedINR(s.savedPaise, formatINR)}</td></tr>
            </tbody>
          </table>
          <h2>Spending by category</h2>
          {s.byCategory.length ? (
            <table>
              <tbody>
                {s.byCategory.map((c) => <tr key={c.categoryId ?? "none"}><th scope="row">{c.name}</th><td>{c.pct}%</td><td>{formatINR(c.amountPaise)}</td></tr>)}
              </tbody>
            </table>
          ) : <p>No spending this month.</p>}
          <h2>Transactions ({txns.data.length})</h2>
          <table>
            <thead><tr><th scope="col">Date</th><th scope="col">Description</th><th scope="col">Category</th><th scope="col">Amount</th></tr></thead>
            <tbody>
              {[...txns.data].sort((a, b) => a.date.localeCompare(b.date)).map((t) => (
                <tr key={t.id}><td>{t.date.slice(8)}/{t.date.slice(5, 7)}</td><td className="wide">{t.description} <SourceBadge type={t.sourceType} labelled /></td><td>{name(t.categoryId)}</td><td>{signedINR(t.amountPaise, formatINR)}</td></tr>
              ))}
            </tbody>
          </table>
          {txns.data.length >= 500 && <p>Only the first 500 transactions are listed. Export CSV for all of them.</p>}
        </div>
      )}
    </div>
  );
}
