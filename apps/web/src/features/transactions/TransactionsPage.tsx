import { Select } from "../../components/Select";
import { Words } from "../../components/Reveal";
import { memo, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { SwipeRow } from "../../components/SwipeRow";
import { hapticSuccess } from "../../lib/haptics";
import { Check, Plus, ReceiptText, Repeat, Search, SlidersHorizontal, X } from "lucide-react";
import {
  CADENCE_LABELS, PAYMENT_METHODS, PAYMENT_METHOD_LABELS, TRANSACTION_SORT_LABELS, TRANSACTION_SORTS, formatINR,
  type Account, type Category, type RecurringTransaction, type Transaction,
} from "@fin/shared";
import { api, currentMonth, useApi } from "../../lib/api";
import { localToday, formatDate } from "../../lib/format";
import { BottomSheet } from "../../components/BottomSheet";
import { dropCoin } from "../../components/Coins";
import { AccountForm } from "../../components/AccountForm";
import { CategoryPicker, categoryPicture } from "../../components/CategoryPicker";
import { EmptyState } from "../../components/EmptyState";
import { useToast } from "../../components/Toast";
import { PAYMENT_METHOD_SHORT } from "./labels";
import { activeFilterCount, buildQuery, defaultFilters, type Filters, type RangeKey, type SortKey } from "./filters";
import { dayLabel, groupByDay, timeOf } from "./groupByDay";
import { TransactionForm } from "./TransactionForm";
import { displayName } from "./displayName";
import { CalendarView } from "./CalendarView";
import { useTransactionList } from "./useTransactionList";
import { DateField } from "../../components/DateField";
import { MoneyInput } from "../../components/MoneyInput";
import { MonthField } from "../../components/DateField";
import { TagManager, type TagCount } from "./TagManager";
import { SourceBadge } from "../links/SourceBadge";
import { PdfDownload } from "../data/PdfDownload";

const RANGES: { value: RangeKey; label: string }[] = [
  { value: "month", label: "A month" }, { value: "last30", label: "Last 30 days" }, { value: "year", label: "This year" }, { value: "all", label: "All time" }, { value: "custom", label: "Custom dates" },
];

interface RowActions {
  open: (t: Transaction) => void;
  remove: (t: Transaction) => void;
  setCategory: (id: string, categoryId: string | null) => void;
  filterTag: (tag: string) => void;
}

/** Memoised: typing in the search box or opening a sheet doesn't redraw rows that haven't changed. */
const Row = memo(function Row({ t, categories, actions, showDate }: { t: Transaction; categories: Category[]; actions: RowActions; showDate: boolean }) {
  const onOpen = () => actions.open(t);
  const cat = categories.find((c) => c.id === t.categoryId);
  const guess = t.needsReview && t.categoryId && t.categorySource === "KEYWORD";
  // A guess is shown as a question, answered with the tick beside it.
  const meta = [showDate ? formatDate(t.date) : null, guess ? null : cat?.name, timeOf(t.occurredAt), t.method ? PAYMENT_METHOD_SHORT[t.method] : null].filter(Boolean);
  const name = displayName(t.description);
  return (
    <SwipeRow className={`txn${t.needsReview ? " review" : ""}`} onEdit={onOpen} onDelete={() => actions.remove(t)}>
      <CategoryPicker iconOnly value={t.categoryId} categories={categories.filter((c) => !c.hidden || c.id === t.categoryId)} onChange={(id) => actions.setCategory(t.id, id)} label={`Category for ${t.description}: ${cat?.name ?? "none yet"}`} />
      <button type="button" className="txn-main" onClick={onOpen} aria-label={`${t.description}, ${formatINR(Math.abs(t.amountPaise))} ${t.amountPaise < 0 ? "out" : "in"}. Edit`}>
        <span className="txn-text">
          <span className="txn-desc"><span>{name}</span>{t.recurringId && <Repeat size={13} aria-label="Repeats" className="muted" />}<SourceBadge type={t.sourceType} /></span>
          <span className="txn-meta muted small">
            {t.needsReview && !t.categoryId && <b className="neg">Needs category</b>}
            {guess && <b className="guess" title={`Kaasu's guess, ${t.confidence}% match`}>{cat?.name}?</b>}
            {meta.join(" · ")}
          </span>
        </span>
        <span className={`txn-amt ${t.amountPaise < 0 ? "neg" : "pos"}`}>{t.amountPaise < 0 ? "−" : "+"}{formatINR(Math.abs(t.amountPaise))}</span>
      </button>
      {guess && (
        <button type="button" className="icon-btn confirm-guess" onClick={() => actions.setCategory(t.id, t.categoryId)} aria-label={`Confirm ${cat?.name ?? "category"} for ${t.description}`}>
          <Check size={20} aria-hidden />
        </button>
      )}
      {(t.note || t.tags.length > 0) && (
        <div className="txn-extra">
          {t.note && <span className="txn-note muted small">{t.note}</span>}
          {t.tags.map((g) => <button key={g} type="button" className="tag-chip" onClick={() => actions.filterTag(g)} aria-label={`Show transactions tagged ${g}`}>#{g}</button>)}
        </div>
      )}
    </SwipeRow>
  );
});

const NO_CATEGORIES: Category[] = [];

function Repeating({ list, accounts, onStopped }: { list: RecurringTransaction[]; accounts: Account[]; onStopped: () => void }) {
  const toast = useToast();
  if (list.length === 0) return null;
  return (
    <section className="card stack" aria-labelledby="rep-h">
      <h2 id="rep-h">Repeating</h2>
      <ul className="rep-list">
        {list.map((r) => (
          <li key={r.id} className="between">
            <span><b>{r.description}</b><br /><span className="muted small">{CADENCE_LABELS[r.cadence]} · next {formatDate(r.nextDate)} · {accounts.find((a) => a.id === r.accountId)?.name ?? ""}</span></span>
            <span className="row tight">
              <b className={r.amountPaise < 0 ? "neg" : "pos"}>{formatINR(Math.abs(r.amountPaise))}</b>
              <button type="button" className="link" onClick={() => void api(`/recurring/${r.id}`, { method: "DELETE" }).then(() => { toast({ message: `Stopped repeating “${r.description}”` }); onStopped(); })}>Stop</button>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function TransactionsPage() {
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const [filters, setFilters] = useState<Filters>(() => ({ ...defaultFilters(currentMonth()), needsReview: params.get("needsReview") === "true" }));
  const [search, setSearch] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [sheet, setSheet] = useState<{ txn: Transaction | null } | null>(null);
  const [view, setView] = useState<"list" | "calendar">("list");
  const shownView = useDeferredValue(view); // the switch moves first, then the screen under it

  const set = <K extends keyof Filters>(k: K, v: Filters[K]) => setFilters((f) => ({ ...f, [k]: v }));

  const [showTags, setShowTags] = useState(false);
  // A tag shows everything that carries it, whenever it was.
  function showTag(tag: string) {
    setShowTags(false);
    setView("list");
    setFilters((f) => ({ ...f, tag, range: "all" }));
  }

  // The add button and the app-wide search arrive here with a request in the address.
  useEffect(() => {
    const q = params.get("q");
    const add = params.get("add");
    const tag = params.get("tag");
    if (q === null && add === null && tag === null) return;
    if (tag !== null) showTag(tag);
    if (q !== null) setView("list");
    if (q !== null) setSearch(q);
    if (add !== null) setSheet({ txn: null });
    setParams({}, { replace: true });
  }, [params, setParams]);
  useEffect(() => {
    const t = window.setTimeout(() => set("q", search), 250); // wait for a pause in typing
    return () => window.clearTimeout(t);
  }, [search]);

  const query = useMemo(() => buildQuery(filters).toString(), [filters]);
  const list = useTransactionList(query);
  const categories = useApi<Category[]>("/categories");
  const accounts = useApi<Account[]>("/accounts");
  const repeating = useApi<RecurringTransaction[]>("/recurring");
  const tags = useApi<TagCount[]>("/transactions/tags");
  const today = useMemo(() => localToday(), []);

  // Create whatever repeating transactions have fallen due. Safe to repeat: each day is only ever created once.
  useEffect(() => {
    api<{ created: number }>(`/recurring/run?today=${today}`, { method: "POST", body: {} })
      .then((r) => { if (r.created > 0) { toast({ message: `Added ${r.created} repeating ${r.created === 1 ? "transaction" : "transactions"}` }); void list.reload(); void repeating.reload(); } })
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Infinite scroll: load the next page when the end of the list comes near.
  const sentinel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    const io = new IntersectionObserver((e) => e[0]?.isIntersecting && list.loadMore(), { rootMargin: "500px" });
    io.observe(el);
    return () => io.disconnect();
  }, [list.loadMore, list.items.length]);

  const cats = categories.data ?? NO_CATEGORIES;
  const dateSorted = filters.sort === "date_desc" || filters.sort === "date_asc";
  const groups = useMemo(() => (dateSorted ? groupByDay(list.items) : []), [list.items, dateSorted]);
  const filtered = activeFilterCount(filters) + (filters.q ? 1 : 0) + (filters.range !== "month" ? 1 : 0) > 0;

  function clearAll() {
    setFilters(defaultFilters(currentMonth()));
    setSearch("");
  }

  async function setCategory(id: string, categoryId: string | null) {
    list.patch(id, { categoryId, needsReview: !categoryId });
    try {
      await api(`/transactions/${id}`, { method: "PATCH", body: { categoryId } });
    } catch (e) {
      toast({ message: `Couldn't change the category: ${(e as Error).message}`, type: "error" });
    }
    void list.reload(); // the server's version, which also puts things back if the change failed
  }

  function deleted(t: Transaction) {
    setSheet(null);
    void list.reload();
    toast({
      message: `Deleted “${t.description}”`,
      action: { label: "Undo", onClick: async () => { await api("/transactions/restore", { method: "POST", body: t }).catch((e: Error) => toast({ message: e.message, type: "error" })); void list.reload(); } },
    });
  }

  async function remove(t: Transaction) {
    try {
      await api(`/transactions/${t.id}`, { method: "DELETE" });
      hapticSuccess();
      deleted(t);
    } catch (e) {
      toast({ message: `Couldn't delete it: ${(e as Error).message}`, type: "error" });
    }
  }

  // One unchanging object for the rows, which always calls the newest version of each function.
  const latest = useRef({ remove, setCategory });
  latest.current = { remove, setCategory };
  const actions = useMemo<RowActions>(
    () => ({
      open: (t) => setSheet({ txn: t }),
      remove: (t) => void latest.current.remove(t),
      setCategory: (id, categoryId) => void latest.current.setCategory(id, categoryId),
      filterTag: showTag,
    }),
    [],
  );
  const row = (t: Transaction, showDate: boolean) => <Row key={t.id} t={t} categories={cats} showDate={showDate} actions={actions} />;

  return (
    <>
      <div className="page-head">
        <div><Words text="Transactions" /></div>
        <button className="primary add-txn" onClick={() => setSheet({ txn: null })}><Plus size={16} aria-hidden /> Add transaction</button>
      </div>

      <div className="seg view-switch" role="radiogroup" aria-label="Show as">
        {(["list", "calendar"] as const).map((v) => (
          <label key={v}>
            <input type="radio" name="view" checked={view === v} onChange={() => setView(v)} />
            {v === "list" ? "List" : "Calendar"}
          </label>
        ))}
      </div>

      {shownView === "calendar" ? (
        <CalendarView month={filters.month} onMonth={(m) => set("month", m)} today={today} categories={cats} refreshKey={list.items} />
      ) : (
      <>
      <div className="row filter-bar">
        <div className="search-field">
          <Search size={16} aria-hidden />
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search transactions" aria-label="Search transactions" />
        </div>
        <Select value={filters.range} onChange={(e) => set("range", e.target.value as RangeKey)} aria-label="Dates" disabled={Boolean(filters.q)} title={filters.q ? "Searching all dates" : undefined}>
          {RANGES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
        </Select>
        {filters.range === "month" && !filters.q && <MonthField value={filters.month} onChange={(e) => set("month", e.target.value)} aria-label="Month" />}
        {filters.range === "custom" && !filters.q && (<>
          <DateField clearable value={filters.from} onChange={(e) => set("from", e.target.value)} aria-label="From date" />
          <DateField clearable value={filters.to} onChange={(e) => set("to", e.target.value)} aria-label="To date" />
        </>)}
        <button type="button" onClick={() => setShowFilters((s) => !s)} aria-expanded={showFilters} aria-controls="more-filters">
          <SlidersHorizontal size={16} aria-hidden /> Filters{activeFilterCount(filters) > 0 && <span className="count-badge">{activeFilterCount(filters)}</span>}
        </button>
      </div>

      {showFilters && (
        <div id="more-filters" className="card filter-panel">
          <label>Category
            <Select icon={categoryPicture(cats)} value={filters.categoryId} onChange={(e) => set("categoryId", e.target.value)}>
              <option value="">Any category</option>
              <option value="none">No category yet</option>
              {cats.filter((c) => !c.hidden).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </label>
          <label>Tag
            <Select value={filters.tag} onChange={(e) => set("tag", e.target.value)}>
              <option value="">Any tag</option>
              {tags.data?.map((t) => <option key={t.tag} value={t.tag}>#{t.tag}</option>)}
            </Select>
          </label>
          <label>Type
            <Select value={filters.type} onChange={(e) => set("type", e.target.value as Filters["type"])}>
              <option value="">Money in and out</option><option value="DEBIT">Money out</option><option value="CREDIT">Money in</option>
            </Select>
          </label>
          <label>Paid with
            <Select value={filters.method} onChange={(e) => set("method", e.target.value as Filters["method"])}>
              <option value="">Any method</option>
              {PAYMENT_METHODS.map((m) => <option key={m} value={m}>{PAYMENT_METHOD_LABELS[m]}</option>)}
            </Select>
          </label>
          <label>Account
            <Select value={filters.accountId} onChange={(e) => set("accountId", e.target.value)}>
              <option value="">All accounts</option>
              {accounts.data?.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </Select>
          </label>
          <label>Amount from (₹)<MoneyInput value={filters.min} onChange={(e) => set("min", e.target.value)} placeholder="0" /></label>
          <label>Amount to (₹)<MoneyInput value={filters.max} onChange={(e) => set("max", e.target.value)} placeholder="Any" /></label>
          <label>Sort by
            <Select value={filters.sort} onChange={(e) => set("sort", e.target.value as SortKey)}>
              {TRANSACTION_SORTS.map((s) => <option key={s} value={s}>{TRANSACTION_SORT_LABELS[s]}</option>)}
            </Select>
          </label>
          <label className="check"><input type="checkbox" checked={filters.needsReview} onChange={(e) => set("needsReview", e.target.checked)} /> Needs a category</label>
          <button type="button" className="link" onClick={() => setShowTags(true)}>Manage tags</button>
          <button type="button" className="link" onClick={clearAll}><X size={14} aria-hidden /> Clear all</button>
        </div>
      )}

      {(filters.tag || filters.categoryId) && (
        <div className="active-filters" aria-label="Filtering by">
          {filters.categoryId && <button type="button" className="tag-chip" onClick={() => set("categoryId", "")} aria-label="Remove category filter">{filters.categoryId === "none" ? "No category" : cats.find((c) => c.id === filters.categoryId)?.name} <X size={12} aria-hidden /></button>}
          {filters.tag && <button type="button" className="tag-chip" onClick={() => set("tag", "")} aria-label="Remove tag filter">#{filters.tag} <X size={12} aria-hidden /></button>}
          <button type="button" className="link small" onClick={clearAll}>Clear all</button>
        </div>
      )}

      {list.error && <p className="error" role="alert">{list.error}</p>}
      <div className="list-head">
      {!list.loading && list.items.length > 0 && (
        <p className="summary-line muted" aria-live="polite">
          {list.total.toLocaleString("en-IN")} {list.total === 1 ? "transaction" : "transactions"} · in <b className="pos">{formatINR(list.totals.inPaise)}</b> · out <b className="neg">{formatINR(list.totals.outPaise)}</b>
        </p>
      )}
        <PdfDownload label="PDF" className="list-pdf" start={{ categoryId: filters.categoryId, tag: filters.tag, ...(filters.range === "custom" && { from: filters.from || undefined, to: filters.to || undefined }) }} />
      </div>

      {list.loading && <div className="skeleton-block" aria-busy="true" aria-label="Loading transactions" />}

      {!list.loading && list.items.length === 0 && !list.error && (
        <EmptyState
          icon={<ReceiptText size={28} aria-hidden />}
          title={filters.q ? `Nothing matches “${filters.q}”` : filtered ? "No transactions match these filters" : "No transactions here yet"}
          body={filters.q ? "Try part of a merchant name, like zomato or rent." : filtered ? "Widen the dates or clear a filter." : "Add one by hand, or import a bank statement to fill the month."}
          action={filtered
            ? <button className="primary" onClick={() => { setFilters(defaultFilters(currentMonth())); setSearch(""); }}>Clear filters</button>
            : <button className="primary" onClick={() => setSheet({ txn: null })}><Plus size={16} aria-hidden /> Add transaction</button>}
        />
      )}

      {dateSorted
        ? groups.map((g) => (
          <section key={g.date} className="day-group" aria-label={dayLabel(g.date, today)}>
            <header className="day-head"><h2>{dayLabel(g.date, today)}</h2><span className={`muted small ${g.netPaise < 0 ? "" : "pos"}`}>{g.netPaise < 0 ? "−" : "+"}{formatINR(Math.abs(g.netPaise))}</span></header>
            <ul className="txn-list card">{g.items.map((t) => row(t, false))}</ul>
          </section>
        ))
        : list.items.length > 0 && <ul className="txn-list flat card">{list.items.map((t) => row(t, true))}</ul>}

      <div ref={sentinel} className="sentinel" aria-hidden />
      {list.loadingMore && <p className="muted small center-text" role="status">Loading more…</p>}
      {!list.hasMore && list.items.length > 20 && <p className="muted small center-text">That’s everything for these filters.</p>}

      </>
      )}

      <Repeating list={repeating.data ?? []} accounts={accounts.data ?? []} onStopped={() => void repeating.reload()} />

      <BottomSheet open={showTags} onClose={() => setShowTags(false)} title="Tags">
        {showTags && <TagManager onPick={showTag} onChanged={(from, to) => { if (filters.tag === from) set("tag", to ?? ""); void list.reload(); void tags.reload(); }} />}
      </BottomSheet>

      <BottomSheet full open={sheet !== null} onClose={() => setSheet(null)} title={sheet?.txn ? "Edit transaction" : "Add transaction"}>
        {sheet && !accounts.data && <p className="muted" role="status">{accounts.error ?? "Getting your accounts…"}</p>}
        {sheet && accounts.data?.length === 0 && (
          <div className="stack entry-main">
            <p className="muted">Name the account this money comes from. Then you can add transactions to it.</p>
            <AccountForm onCreated={() => void accounts.reload()} />
          </div>
        )}
        {sheet && accounts.data && accounts.data.length > 0 && (
          <TransactionForm
            key={sheet.txn?.id ?? "new"} txn={sheet.txn} accounts={accounts.data} categories={cats}
            onSaved={(m, paise) => { if (!sheet.txn) dropCoin(paise); setSheet(null); hapticSuccess(); toast({ message: m }); void list.reload(); void repeating.reload(); void tags.reload(); }}
            onDeleted={deleted}
          />
        )}
      </BottomSheet>
    </>
  );
}
