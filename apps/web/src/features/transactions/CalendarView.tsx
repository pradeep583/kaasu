import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { formatINR, type Category, type Transaction } from "@fin/shared";
import { useApi } from "../../lib/api";
import { BottomSheet } from "../../components/BottomSheet";
import { compactAmount, monthCells, shiftMonth, summarizeDays } from "./calendar";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const format = (date: string, options: Intl.DateTimeFormatOptions) => new Date(`${date}T00:00:00Z`).toLocaleDateString("en-IN", { ...options, timeZone: "UTC" });

/** A month at a glance; tap a day to see what happened. `refreshKey` changes when transactions do. */
export function CalendarView({ month, onMonth, today, categories, refreshKey }: {
  month: string; onMonth: (m: string) => void; today: string; categories: Category[]; refreshKey: unknown;
}) {
  const { data, error, loading, reload } = useApi<Transaction[]>(`/transactions?month=${month}`);
  const days = useMemo(() => summarizeDays((data ?? []).filter((t) => t.date.startsWith(month))), [data, month]);
  const [open, setOpen] = useState<string | null>(null);
  const last = useRef<string | null>(null);
  if (open) last.current = open;
  const shownDate = open ?? last.current; // keeps its content while the sheet slides away
  const day = shownDate ? days.get(shownDate) : undefined;

  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    void reload();
  }, [refreshKey, reload]);

  const title = format(`${month}-01`, { month: "long", year: "numeric" });

  return (
    <section className="calendar card" aria-label={`Calendar, ${title}`}>
      <header className="cal-head">
        <button type="button" className="icon-btn" onClick={() => onMonth(shiftMonth(month, -1))} aria-label="Previous month"><ChevronLeft size={22} aria-hidden /></button>
        <h2 aria-live="polite">{title}</h2>
        <button type="button" className="icon-btn" onClick={() => onMonth(shiftMonth(month, 1))} aria-label="Next month"><ChevronRight size={22} aria-hidden /></button>
      </header>

      {error && !data && <p className="error" role="alert">{error} <button type="button" className="link" onClick={() => void reload()}>Try again</button></p>}

      <div key={month} className="cal-grid" aria-busy={loading}>
        {WEEKDAYS.map((d) => <span key={d} className="cal-weekday" aria-hidden>{d}</span>)}
        {monthCells(month).map((date, i) => {
          if (!date) return <span key={`blank-${i}`} />;
          const s = days.get(date);
          const said = s ? [s.outPaise ? `spent ${formatINR(s.outPaise)}` : "", s.inPaise ? `received ${formatINR(s.inPaise)}` : ""].filter(Boolean).join(", ") : "no activity";
          return (
            <button key={date} type="button" className={`cal-day${date === today ? " today" : ""}${date > today ? " future" : ""}`} onClick={() => setOpen(date)} aria-label={`${format(date, { day: "numeric", month: "long" })}: ${said}`}>
              <span className="cal-num">{Number(date.slice(8))}</span>
              {s && (
                <>
                  <span className="cal-marks" aria-hidden>{s.outPaise > 0 && <i className="mark-out" />}{s.inPaise > 0 && <i className="mark-in" />}</span>
                  <span className={`cal-net ${s.netPaise < 0 ? "neg" : "pos"}`} aria-hidden>{compactAmount(s.netPaise)}</span>
                </>
              )}
            </button>
          );
        })}
      </div>

      <p className="cal-legend muted"><span><i className="mark-out" aria-hidden /> Spent</span><span><i className="mark-in" aria-hidden /> Received</span></p>
      {data?.length === 500 && <p className="muted small">This month has more than 500 transactions. The calendar shows the latest 500.</p>}

      <BottomSheet open={open !== null} onClose={() => setOpen(null)} title={shownDate ? format(shownDate, { weekday: "long", day: "numeric", month: "long" }) : ""}>
        {!day ? (
          <p className="muted cal-none">No activity</p>
        ) : (
          <>
            <p className="cal-totals">
              {day.outPaise > 0 && <span>Spent <b className="neg">{formatINR(day.outPaise)}</b></span>}
              {day.inPaise > 0 && <span>Received <b className="pos">{formatINR(day.inPaise)}</b></span>}
            </p>
            <ul className="cal-list">
              {day.items.map((t) => (
                <li key={t.id}>
                  <span className="cal-what">
                    <b>{t.description}</b>
                    <span className="muted small">{categories.find((c) => c.id === t.categoryId)?.name ?? "No category"} · {t.amountPaise < 0 ? "Debit" : "Credit"}</span>
                  </span>
                  <span className={`cal-amt ${t.amountPaise < 0 ? "neg" : "pos"}`}>{t.amountPaise < 0 ? "−" : "+"}{formatINR(Math.abs(t.amountPaise))}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </BottomSheet>
    </section>
  );
}
