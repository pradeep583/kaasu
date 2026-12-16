import { Words } from "../../components/Reveal";
import { useMemo, useState, useDeferredValue } from "react";
import { Link } from "react-router-dom";
import { Layers, Plus, Repeat, TrendingUp, EyeOff } from "lucide-react";
import {
  CADENCE_LABELS, formatINR, maskText, type CancelSuggestion, type SubscriptionItem, type SubscriptionOverview, type SubscriptionStatus,
} from "@fin/shared";
import { useApi } from "../../lib/api";
import { localToday, formatDate } from "../../lib/format";
import { BottomSheet } from "../../components/BottomSheet";
import { EmptyState } from "../../components/EmptyState";
import { dueLabel } from "./due";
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
    </section>
  );
}

export function SubscriptionsPage() {
  const today = useMemo(() => localToday(), []);
  const overview = useApi<SubscriptionOverview>(`/subscriptions/overview?today=${today}`);
  const [filter, setFilter] = useState<Filter>("ALL");
  const [draft, setDraft] = useState<Draft | null>(null);

  const data = overview.data;
  const items = data?.items ?? [];
  const showing = useDeferredValue(filter); // the pill moves first, then the cards
  const shown = items.filter((i) => showing === "ALL" || i.status === showing);
  const t = data?.totals;

  const open = (i: SubscriptionItem) => setDraft(i.id ? i : { ...i, id: undefined });
  const saved = () => { setDraft(null); void overview.reload(); };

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

      {overview.error && <p className="error" role="alert">{overview.error}</p>}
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
          <ul className="sub-list card">
            {shown.map((s) => (
              <li key={s.id ?? `d-${s.name}`}>
                <button type="button" className={`sub-row status-${s.status.toLowerCase()}`} onClick={() => open(s)} aria-label={`${s.name}, ${formatINR(s.amountPaise)} ${CADENCE_LABELS[s.cadence].toLowerCase()}. ${s.source === "DETECTED" ? "Track" : "Edit"}`}>
                  <ServiceLogo name={s.name} logoKey={s.logoKey} domain={s.domain} size={40} />
                  <span className="sub-text">
                    <b>{s.name}</b>
                    <span className="muted small">
                      {formatINR(s.amountPaise)} · {CADENCE_LABELS[s.cadence]}
                      {s.priceChanged && s.previousAmountPaise ? ` · was ${formatINR(s.previousAmountPaise)}` : ""}
                    </span>
                  </span>
                  <span className="sub-when">
                    {s.source === "DETECTED" ? <span className="cadence">Detected</span>
                      : s.status !== "ACTIVE" ? <span className="cadence">{s.status === "PAUSED" ? "Paused" : "Cancelled"}</span>
                      : <DueBadge days={s.daysUntil} />}
                    <span className="muted small">{formatDate(s.nextDate)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      <BottomSheet open={draft !== null} onClose={() => setDraft(null)} title={draft?.id ? "Edit subscription" : draft?.name ? "Track subscription" : "Add subscription"}>
        {draft && <SubscriptionForm key={draft.id ?? draft.name ?? "new"} draft={draft} onSaved={saved} onClose={() => setDraft(null)} />}
      </BottomSheet>
    </>
  );
}
