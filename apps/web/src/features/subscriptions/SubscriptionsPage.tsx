import { Words } from "../../components/Reveal";
import { useMemo, useState, useDeferredValue } from "react";
import { Link } from "react-router-dom";
import { motion } from "motion/react";
import { useReducedMotion } from "../../lib/motion";
import { Layers, Pause, Pencil, Play, Plus, Repeat, TrendingUp, EyeOff } from "lucide-react";
import {
  CADENCE_LABELS, PAYMENT_METHOD_LABELS, formatINR, maskText, type CancelSuggestion, type SubscriptionItem, type SubscriptionOverview, type SubscriptionStatus,
} from "@fin/shared";
import { api, useApi } from "../../lib/api";
import { localToday, formatDate } from "../../lib/format";
import { BottomSheet } from "../../components/BottomSheet";
import { EmptyState } from "../../components/EmptyState";
import { dateParts, dueLabel } from "./due";
import { ServiceLogo } from "./ServiceLogo";
import { SubscriptionForm, type Draft } from "./SubscriptionForm";

type Filter = "ALL" | SubscriptionStatus;
const FILTERS: { value: Filter; label: string }[] = [
  { value: "ALL", label: "All" }, { value: "ACTIVE", label: "Active" }, { value: "PAUSED", label: "Paused" }, { value: "CANCELLED", label: "Cancelled" },
];
const SUGGESTION_ICON = { overlap: Layers, "price-hike": TrendingUp, "not-seen": EyeOff } as const;

function DueBadge({ days }: { days: number }) {
  const { text, tone } = dueLabel(days);
  return <span className={`due due-${tone}`}>{text}</span>;
}

function Suggestions({ list }: { list: CancelSuggestion[] }) {
  if (list.length === 0) return null;
  return (
    <section className="card stack" aria-labelledby="save-h">
      <div className="sheet-head"><h2 id="save-h">Ways to save</h2><span className="muted small">{list.length} {list.length === 1 ? "suggestion" : "suggestions"}</span></div>
      <ul className="suggest-list">
        {list.map((s) => {
          const Icon = SUGGESTION_ICON[s.kind];
          return (
            <li key={`${s.kind}-${s.names.join("|")}`}>
              <span className="suggest-ico"><Icon size={18} aria-hidden /></span>
              <div><strong>{maskText(s.title)}</strong><p className="muted">{maskText(s.detail)}</p></div>
            </li>
          );
        })}
      </ul>
      <p className="muted small">Suggestions come from the subscriptions and statements you have added. They are hints, not advice.</p>
    </section>
  );
}

function Timeline({ items, onOpen }: { items: SubscriptionItem[]; onOpen: (i: SubscriptionItem) => void }) {
  const upcoming = items.filter((i) => i.status === "ACTIVE" && i.daysUntil <= 60).slice(0, 8);
  if (upcoming.length === 0) return null;
  return (
    <section className="card stack" aria-labelledby="soon-h">
      <h2 id="soon-h">Coming up</h2>
      <ol className="timeline">
        {upcoming.map((i) => {
          const { day, month } = dateParts(i.nextDate);
          return (
            <li key={`${i.id ?? i.name}`}>
              <div className="tl-date" aria-hidden><b>{day}</b><span>{month}</span></div>
              <button type="button" className="tl-card" onClick={() => onOpen(i)} aria-label={`${i.name}, ${formatINR(i.amountPaise)}, ${dueLabel(i.daysUntil).text}. Open`}>
                <ServiceLogo name={i.name} logoKey={i.logoKey} domain={i.domain} size={34} />
                <span className="tl-name"><b>{i.name}</b><small className="muted">{CADENCE_LABELS[i.cadence]}</small></span>
                <span className="tl-amt">{formatINR(i.amountPaise)}</span>
                <DueBadge days={i.daysUntil} />
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

export function SubscriptionsPage() {
  const today = useMemo(() => localToday(), []);
  const overview = useApi<SubscriptionOverview>(`/subscriptions/overview?today=${today}`);
  const [filter, setFilter] = useState<Filter>("ALL");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reduce = useReducedMotion();

  const data = overview.data;
  const items = data?.items ?? [];
  const showing = useDeferredValue(filter); // the pill moves first, then the cards
  const shown = items.filter((i) => showing === "ALL" || i.status === showing);
  const t = data?.totals;

  const open = (i: SubscriptionItem) => setDraft(i.id ? i : { ...i, id: undefined });
  const saved = () => { setDraft(null); void overview.reload(); };

  async function setStatus(i: SubscriptionItem, status: SubscriptionStatus) {
    if (!i.id) return;
    setError(null);
    try {
      await api(`/subscriptions/${i.id}`, { method: "PATCH", body: { status } });
      void overview.reload();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <>
      <div className="page-head">
        <div>
          <Words text="Subscriptions" />
          {t && t.activeCount > 0 && (
            <p className="muted">
              {t.activeCount} active {t.activeCount === 1 ? "subscription costs" : "subscriptions cost"} {formatINR(t.monthlyPaise)} a month, {formatINR(t.annualPaise)} a year.
              {t.pausedCount > 0 && ` ${t.pausedCount} paused.`}
            </p>
          )}
        </div>
        <button className="primary" onClick={() => setDraft({})}><Plus size={16} aria-hidden /> Add subscription</button>
      </div>

      {(overview.error || error) && <p className="error" role="alert">{overview.error ?? error}</p>}
      {overview.loading && !data && <div className="skeleton-block" aria-busy="true" aria-label="Loading subscriptions" />}

      {data && items.length === 0 && (
        <EmptyState
          icon={<Repeat size={28} aria-hidden />}
          title="No subscriptions yet"
          body="Add the ones you pay for, or import two months of statements and Kaasu will spot the repeating charges."
          action={<span className="row tight"><button className="primary" onClick={() => setDraft({})}><Plus size={16} aria-hidden /> Add subscription</button><Link className="btn" to="/import">Import a statement</Link></span>}
        />
      )}

      {data && items.length > 0 && (
        <>
          <Suggestions list={data.suggestions} />
          <Timeline items={items} onOpen={open} />

          <div className="between list-controls">
            <h2>All subscriptions</h2>
            <div className="seg" role="radiogroup" aria-label="Show">
              {FILTERS.map((f) => (
                <label key={f.value}>
                  <input type="radio" name="sub-filter" checked={filter === f.value} onChange={() => setFilter(f.value)} />
                  {f.label}
                </label>
              ))}
            </div>
          </div>

          {shown.length === 0 && <p className="muted">Nothing {filter.toLowerCase()} right now.</p>}
          <div className="stubs">
            {shown.map((s, idx) => (
              <motion.article
                key={s.id ?? `d-${s.name}`}
                className={`stub sub-stub status-${s.status.toLowerCase()}`}
                initial={reduce ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, delay: Math.min(idx, 5) * 0.02, ease: [0.16, 1, 0.3, 1] }}
              >
                <div className="stub-top">
                  <ServiceLogo name={s.name} logoKey={s.logoKey} domain={s.domain} />
                  <div className="stub-title"><strong>{s.name}</strong><div className="muted small">{formatINR(s.amountPaise)} · {CADENCE_LABELS[s.cadence]}</div></div>
                  {s.source === "DETECTED" ? <span className="cadence">Detected</span> : s.status !== "ACTIVE" && <span className="cadence">{s.status === "PAUSED" ? "Paused" : "Cancelled"}</span>}
                </div>
                <div className="stub-perf" aria-hidden />
                <dl>
                  <dt>{s.status === "ACTIVE" ? "Next renewal" : "Was due"}</dt><dd>{formatDate(s.nextDate)}</dd>
                  <dt>Per year</dt><dd>{formatINR(s.annualCostPaise)}</dd>
                  {s.method && <><dt>Paid with</dt><dd>{PAYMENT_METHOD_LABELS[s.method]}</dd></>}
                </dl>
                <div className="stub-foot">
                  {s.status === "ACTIVE" ? <DueBadge days={s.daysUntil} /> : <span />}
                  {s.priceChanged && s.previousAmountPaise && <span className="badge warn">Was {formatINR(s.previousAmountPaise)}</span>}
                  <span className="grow" />
                  {s.source === "DETECTED" ? (
                    <button type="button" onClick={() => open(s)}><Plus size={15} aria-hidden /> Track</button>
                  ) : (
                    <>
                      {s.status === "ACTIVE" && <button type="button" className="icon-btn" onClick={() => void setStatus(s, "PAUSED")} aria-label={`Pause ${s.name}`}><Pause size={16} aria-hidden /></button>}
                      {s.status === "PAUSED" && <button type="button" className="icon-btn" onClick={() => void setStatus(s, "ACTIVE")} aria-label={`Resume ${s.name}`}><Play size={16} aria-hidden /></button>}
                      <button type="button" className="icon-btn" onClick={() => open(s)} aria-label={`Edit ${s.name}`}><Pencil size={16} aria-hidden /></button>
                    </>
                  )}
                </div>
              </motion.article>
            ))}
          </div>
        </>
      )}

      <BottomSheet open={draft !== null} onClose={() => setDraft(null)} title={draft?.id ? "Edit subscription" : draft?.name ? "Track subscription" : "Add subscription"}>
        {draft && <SubscriptionForm key={draft.id ?? draft.name ?? "new"} draft={draft} onSaved={saved} onClose={() => setDraft(null)} />}
      </BottomSheet>
    </>
  );
}
