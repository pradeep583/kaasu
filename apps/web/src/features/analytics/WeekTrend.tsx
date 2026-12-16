import { useState } from "react";
import { formatINR, type Category, type Transaction } from "@fin/shared";
import { useApi } from "../../lib/api";
import { compareWords, summarizeWeek, weekRange } from "./week";

const dayName = (date: string, length: "short" | "long") => new Date(`${date}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: length, timeZone: "UTC" });

let hasGrown = false; // the bars grow in once each time the app is opened, not on every visit

/** This week, day by day: money out beside money in, and how spending compares with last week. */
export function WeekTrend({ today, categories }: { today: string; categories: Category[] }) {
  const { from, to } = weekRange(today);
  const { data, error, reload } = useApi<Transaction[]>(`/transactions?from=${from}&to=${to}`);
  const [grow] = useState(() => !hasGrown);
  const [picked, setPicked] = useState<string | null>(null);

  if (!data) {
    return (
      <section className="sheet week" aria-label="This week">
        <div className="sheet-head"><h2>This week</h2></div>
        {error
          ? <p className="error" role="alert">{error} <button type="button" className="link" onClick={() => void reload()}>Try again</button></p>
          : <div className="skeleton week-skeleton" aria-busy="true" aria-label="Loading this week" />}
      </section>
    );
  }

  hasGrown = true;
  const week = summarizeWeek(data, categories, today);
  const top = Math.max(1, ...week.days.map((d) => Math.max(d.spentPaise, d.earnedPaise)));
  const height = (paise: number) => (paise ? `${Math.max(3, (paise / top) * 100)}%` : "0%");
  const shown = week.days.find((d) => d.date === picked);

  return (
    <section className="sheet week" aria-label="This week">
      <div className="sheet-head"><h2>This week</h2></div>
      <p className="week-compare">{compareWords(week.spentPaise, week.lastSpentPaise)}</p>
      <div className={`week-bars${grow ? " grow" : ""}`}>
        {week.days.map((d) => (
          <button
            key={d.date}
            type="button"
            className={`week-day${d.date === today ? " today" : ""}`}
            aria-pressed={picked === d.date}
            aria-label={`${dayName(d.date, "long")}: spent ${formatINR(d.spentPaise)}, earned ${formatINR(d.earnedPaise)}`}
            onClick={() => setPicked((p) => (p === d.date ? null : d.date))}
          >
            <span className="week-pair" aria-hidden>
              <i className="spent" style={{ height: height(d.spentPaise) }} />
              <i className="earned" style={{ height: height(d.earnedPaise) }} />
            </span>
            <span className="week-name" aria-hidden>{dayName(d.date, "short")}</span>
          </button>
        ))}
      </div>
      <p className="week-totals" aria-live="polite">
        <span>{shown ? dayName(shown.date, "long") : "So far"}</span>
        <span><i className="key spent" aria-hidden /> Spent <b>{formatINR(shown ? shown.spentPaise : week.spentPaise)}</b></span>
        <span><i className="key earned" aria-hidden /> Earned <b>{formatINR(shown ? shown.earnedPaise : week.earnedPaise)}</b></span>
      </p>
    </section>
  );
}
