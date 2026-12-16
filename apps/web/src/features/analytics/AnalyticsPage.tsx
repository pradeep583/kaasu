import { RevealSection, Words } from "../../components/Reveal";
import { useState } from "react";
import { Link } from "react-router-dom";
import { formatINR, maskText, type AnalyticsSummary, type InsightReport } from "@fin/shared";
import { useCachedApi } from "../../lib/useCachedApi";
import { localToday } from "../../lib/format";
import { PageSkeleton } from "../../components/Skeleton";
import { EmptyState } from "../../components/EmptyState";
import { donutParts, longMonth, signedINR } from "./chart-math";
import { displayName } from "../transactions/displayName";
import { Donut } from "./Donut";
import { IncomeExpenseBars, SavedLine, TrendTable } from "./MonthCharts";
import { InsightList } from "./Insights";
import { OfflineNote } from "./OfflineNote";
import { MonthField } from "../../components/DateField";

const shortDate = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

export function AnalyticsPage() {
  const today = localToday();
  const [month, setMonth] = useState(today.slice(0, 7));
  const summary = useCachedApi<AnalyticsSummary>(`/analytics/summary?month=${month}&today=${today}`, `summary.${month}`);
  const report = useCachedApi<InsightReport>(`/analytics/insights?today=${today}`, "insights");
  const s = summary.data;
  const reload = () => {
    void summary.reload();
    void report.reload();
  };
  const maxMerchant = s?.topMerchants[0]?.amountPaise ?? 0;
  const change = s?.previousExpensePaise ? Math.round(((s.expensePaise - s.previousExpensePaise) / s.previousExpensePaise) * 100) : null;

  // Nothing in this month or the five before it: charts of zeros would say nothing.
  const empty = Boolean(s) && !s!.incomePaise && !s!.expensePaise && s!.trend.every((p) => !p.incomePaise && !p.expensePaise);

  return (
    <>
      <div className="an-head">
        <Words text="Analytics" />
        <MonthField value={month} max={today.slice(0, 7)} onChange={(e) => e.target.value && setMonth(e.target.value)} aria-label="Month" />
      </div>

      {summary.savedAt && <OfflineNote savedAt={summary.savedAt} onRetry={reload} />}

      {!s ? (
        summary.error ? (
          <div className="banner warn" role="alert">
            <span>Couldn't load your analytics: {summary.error}</span>
            <button className="link" onClick={reload}>Try again</button>
          </div>
        ) : (
          <PageSkeleton />
        )
      ) : empty ? (
        <EmptyState
          title="Nothing to chart yet"
          body="Add a few transactions or import a bank statement, and your spending shows up here."
          action={<Link to="/import" className="btn primary">Import a statement</Link>}
        />
      ) : (
        <div className={`an-body${summary.loading ? " stale" : ""}`}>
          <section className="sheet an-summary" aria-label={`Summary for ${longMonth(s.month)}`}>
            <span className="muted small">Spent in {longMonth(s.month)}</span>
            <strong>{formatINR(s.expensePaise)}</strong>
            <span className="muted small">{change === null ? "No earlier month to compare" : change === 0 ? "Same as the month before" : `${Math.abs(change)}% ${change > 0 ? "more" : "less"} than the month before`}</span>
            <dl>
              <div><dt>Saved</dt><dd className={s.savedPaise < 0 ? "neg" : ""}>{s.savedPct === null ? "No income" : `${s.savedPct}%`}</dd></div>
              <div><dt>A day</dt><dd>{formatINR(s.dailyAveragePaise)}</dd></div>
              <div><dt>Biggest</dt><dd>{s.biggest ? formatINR(s.biggest.amountPaise) : "None"}</dd></div>
            </dl>
            {s.biggest && <span className="muted small clip">Biggest: {displayName(s.biggest.description)}, {shortDate(s.biggest.date)}</span>}
          </section>

          <div className="an-grid">
            <RevealSection>
              <div className="sheet-head"><h2>Where it went</h2></div>
              {s.expensePaise > 0 ? (
                <Donut parts={donutParts(s.byCategory, s.colorOrder)} totalPaise={s.expensePaise} />
              ) : (
                <p className="muted">No spending in {longMonth(s.month)}. <Link to="/transactions">Add a transaction</Link> or <Link to="/import">import a statement</Link>.</p>
              )}
            </RevealSection>

            <RevealSection>
              <div className="sheet-head"><h2>Top places you paid</h2></div>
              {s.topMerchants.length ? (
                s.topMerchants.map((m) => (
                  <div key={m.name} className="merchant">
                    <div className="between">
                      <span>{m.name} <span className="muted small">{m.count > 1 ? `${m.count} times` : ""}</span></span>
                      <strong>{formatINR(m.amountPaise)}</strong>
                    </div>
                    <div className="ink"><i style={{ display: "block", height: "100%", width: `${(m.amountPaise / maxMerchant) * 100}%` }} /></div>
                  </div>
                ))
              ) : (
                <p className="muted">Nothing yet.</p>
              )}
            </RevealSection>

            <RevealSection>
              <div className="sheet-head"><h2>Money in and out</h2></div>
              <IncomeExpenseBars points={s.trend} />
              <TrendTable points={s.trend} />
            </RevealSection>

            <RevealSection>
              <div className="sheet-head"><h2>Left over each month</h2></div>
              <SavedLine points={s.trend} />
            </RevealSection>

            <RevealSection>
              <div className="sheet-head"><h2>Insights</h2><span className="muted small">As of today</span></div>
              {report.data ? <InsightList insights={report.data.insights} /> : <p className="muted">{report.error ? "Couldn't load insights." : "Loading insights…"}</p>}
            </RevealSection>

            {report.data && (
              <RevealSection>
                <div className="sheet-head"><h2>Recap</h2></div>
                <h3>This week</h3>
                <p className="recap-text">{maskText(report.data.week.text)}</p>
                <h3>This month</h3>
                <p className="recap-text">{maskText(report.data.month.text)}</p>
                <p className="muted small">Worked out on your own server from your transactions. Nothing is sent to an AI service.</p>
              </RevealSection>
            )}
          </div>
        </div>
      )}
    </>
  );
}
