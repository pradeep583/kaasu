import { Select } from "../../components/Select";
import { useState } from "react";
import { Check, X } from "lucide-react";
import type { ChallengeOverview } from "@fin/shared";
import { api, useApi } from "../../lib/api";
import { localToday } from "../../lib/format";
import { Skeleton } from "../../components/Skeleton";
import { longDate } from "./labels";
import { askConfirm } from "../../components/Dialog";

const days = (n: number) => `${n} ${n === 1 ? "day" : "days"}`;

export function ChallengeTab() {
  const today = localToday();
  const data = useApi<ChallengeOverview>(`/challenges?today=${today}`);
  const [length, setLength] = useState(7);
  const [error, setError] = useState<string | null>(null);

  if (!data.data) {
    return data.error ? <p className="field-error" role="alert">{data.error} <button className="link" onClick={() => void data.reload()}>Try again</button></p> : <Skeleton h={180} />;
  }
  const { streak, challenge } = data.data;
  const stale = streak.lastEntry && (Date.parse(today) - Date.parse(streak.lastEntry)) / 86_400_000 > 3;

  async function run(work: () => Promise<unknown>) {
    try {
      await work();
      setError(null);
      await data.reload();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <>
      <div className="streak-row">
        <div className="sheet"><span className="muted small">Current streak</span><strong>{days(streak.current)}</strong><span className="muted small">without optional spending</span></div>
        <div className="sheet"><span className="muted small">Best streak</span><strong>{days(streak.best)}</strong><span className="muted small">in the past year</span></div>
        <div className="sheet"><span className="muted small">Last 30 days</span><strong>{streak.last30}</strong><span className="muted small">no-spend days</span></div>
      </div>
      {stale && <p className="banner warn" role="status">Your last entry is from {longDate(streak.lastEntry!)}. Days since then count as no-spend until you add or import them.</p>}

      <section className="sheet">
        <div className="sheet-head"><h2>No-spend challenge</h2></div>
        {challenge ? (
          <>
            <p>
              <b>{challenge.finished ? "Finished: " : ""}{challenge.cleanDays} of {challenge.days.length} days clean</b>
              <span className="muted">, {longDate(challenge.startDate)} to {longDate(challenge.endDate)}{challenge.spentDays ? `. Spent on ${days(challenge.spentDays)}.` : "."}</span>
            </p>
            <ol className="day-grid">
              {challenge.days.map((d) => (
                <li key={d.date} className={`day ${d.state}`} aria-label={`${longDate(d.date)}: ${d.state === "clean" ? "no spending" : d.state === "spent" ? "spent" : "still to come"}`} title={longDate(d.date)}>
                  <span aria-hidden>{Number(d.date.slice(8))}</span>
                  {d.state === "clean" ? <Check size={13} aria-hidden /> : d.state === "spent" ? <X size={13} aria-hidden /> : null}
                </li>
              ))}
            </ol>
          </>
        ) : (
          <p className="muted">Pick a length and try to get through it without optional spending.</p>
        )}

        <div className="goal-actions">
          {(!challenge || challenge.finished) && (
            <>
              <Select value={length} onChange={(e) => setLength(Number(e.target.value))} aria-label="Challenge length" style={{ width: "auto" }}>
                {[7, 14, 30].map((n) => <option key={n} value={n}>{n} days</option>)}
              </Select>
              <button className="primary" onClick={() => void run(() => api("/challenges", { method: "POST", body: { days: length, startDate: today } }))}>Start today</button>
            </>
          )}
          {challenge && !challenge.finished && (
            <button className="link danger-link" onClick={() => void askConfirm({ title: "End this challenge?", body: "Its progress is discarded.", yes: "End it", danger: true }).then((ok) => { if (ok) void run(() => api(`/challenges/${challenge.id}`, { method: "DELETE" })); })}>End challenge</button>
          )}
        </div>
        {error && <p className="field-error" role="alert">{error}</p>}
        <p className="muted small">Rent, bills, EMIs, insurance, subscriptions, family support, savings and transfers don't break a day.</p>
      </section>
    </>
  );
}
