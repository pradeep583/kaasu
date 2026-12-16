import { WeekTrend } from "../features/analytics/WeekTrend";
import { Link } from "react-router-dom";
import { AlertTriangle, ArrowRight, FileUp, HandCoins, PiggyBank, Repeat, Upload, ChartPie } from "lucide-react";
import { formatINR, type Account, type BudgetRow, type AnalyticsSummary, type Category, type InsightReport, type InvestmentSummary, type LoanOverview, type NetWorthSummary, type OverallBudget, type SubscriptionOverview, type Transaction } from "@fin/shared";
import { useApi } from "../lib/api";
import { useCachedApi } from "../lib/useCachedApi";
import { PageSkeleton } from "../components/Skeleton";
import { InsightList } from "../features/analytics/Insights";
import { OfflineNote } from "../features/analytics/OfflineNote";
import { donutParts, signedINR } from "../features/analytics/chart-math";
import { AccountForm } from "../components/AccountForm";
import { CountUp, Draw } from "../components/motion";
import { EmptyState } from "../components/EmptyState";
import { CategoryIcon } from "../components/icons";
import { localToday, formatDate } from "../lib/format";
import { safeToSpend } from "../features/dashboard/safeToSpend";
import { SafeToSpendCard } from "../features/dashboard/SafeToSpendCard";
import { SourceBadge } from "../features/links/SourceBadge";
import { displayName } from "../features/transactions/displayName";

const daysSince = (date: string | null) => (date ? Math.floor((Date.now() - Date.parse(`${date}T00:00:00Z`)) / 86_400_000) : null);
const monthTitle = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });

export function Dashboard() {
  const today = localToday();
  const month = today.slice(0, 7);
  const accounts = useApi<Account[]>("/accounts");
  const summary = useCachedApi<AnalyticsSummary>(`/analytics/summary?month=${month}&today=${today}`, `summary.${month}`);
  const report = useCachedApi<InsightReport>(`/analytics/insights?today=${today}`, "insights");
  const categories = useApi<Category[]>("/categories");
  const budgets = useApi<BudgetRow[]>(`/budgets?month=${month}`);
  const subs = useApi<SubscriptionOverview>(`/subscriptions/overview?today=${today}`);
  const overall = useApi<OverallBudget>("/overall-budget");
  const loans = useApi<LoanOverview>(`/loans?today=${today}`);
  const review = useApi<Transaction[]>("/transactions?needsReview=true");
  const recent = useApi<{ items: Transaction[] }>("/transactions?cursor=0&limit=4");
  const worth = useApi<NetWorthSummary>("/net-worth");
  const holdings = useApi<{ summary: InvestmentSummary }>("/holdings");

  if (accounts.loading || (summary.loading && !summary.data)) return <PageSkeleton />;
  if (accounts.data && accounts.data.length === 0) {
    return (
      <EmptyState
        icon={<FileUp size={28} aria-hidden />}
        title="Add your first account"
        body="Name the account you want to track, then import a statement (PDF or CSV) from your bank. No bank password is needed."
        action={<AccountForm onCreated={() => void accounts.reload()} />}
      />
    );
  }

  const s = summary.data;
  const spent = s?.expensePaise ?? 0;
  const income = s?.incomePaise ?? 0;
  // Your overall monthly budget wins; without one, the category limits added up.
  const plan = overall.data?.limitPaise ?? (budgets.data ?? []).reduce((sum, b) => sum + b.limitPaise, 0);
  // Spending strip: same categories and colors as the donut on Analytics.
  const segments = s ? donutParts(s.byCategory, s.colorOrder) : [];

  const stale = (accounts.data ?? []).filter((a) => (daysSince(a.lastTransactionDate) ?? 0) > 35);
  const pct = plan ? Math.round((spent / plan) * 100) : null;
  const emis = (loans.data?.items ?? []).filter((l) => l.nextDate);
  // A loan payment can also be spotted as a "subscription" in your statements; count it once.
  const isEmi = (amount: number) => emis.some((l) => Math.abs(l.emiPaise - amount) <= l.emiPaise * 0.01);
  const bills = [
    ...(subs.data?.items ?? []).filter((i) => i.status === "ACTIVE" && !isEmi(i.amountPaise)).map((i) => ({ amountPaise: i.amountPaise, date: i.nextDate, weekly: i.cadence === "WEEKLY" })),
    ...emis.map((l) => ({ amountPaise: l.nextPaymentPaise, date: l.nextDate! })),
  ];
  // Wait for everything that goes into the figure, so it doesn't appear and then change.
  const safeReady = Boolean(s && subs.data && loans.data && overall.data && budgets.data);
  const coming = [
    ...(subs.data?.items ?? []).filter((i) => i.status === "ACTIVE" && !isEmi(i.amountPaise)).map((i) => ({ key: `s-${i.id ?? i.name}`, name: i.name, date: i.nextDate, amountPaise: i.amountPaise, emi: false })),
    ...emis.map((l) => ({ key: `l-${l.id}`, name: l.name, date: l.nextDate!, amountPaise: l.nextPaymentPaise, emi: true })),
  ].sort((a, b) => a.date.localeCompare(b.date)).slice(0, 4);
  // The three budgets under most pressure; the rest are on the Budgets page.
  const pressure = [...(budgets.data ?? [])].sort((a, b) => b.spentPaise / (b.limitPaise || 1) - a.spentPaise / (a.limitPaise || 1)).slice(0, 3);
  const catById = (id: string) => categories.data?.find((c) => c.id === id);

  return (
    <>
      {stale.length > 0 && (
        <div className="banner warn" role="status">
          <AlertTriangle size={18} aria-hidden />
          <span>
            Data may be out of date for {stale.map((a) => `${a.name} (last entry ${a.lastTransactionDate ? formatDate(a.lastTransactionDate) : "never"})`).join(", ")}. <Link to="/import">Import a newer statement</Link>
          </span>
        </div>
      )}

      {summary.savedAt && <OfflineNote savedAt={summary.savedAt} onRetry={() => { void summary.reload(); void report.reload(); }} />}
      {!s && summary.error && <div className="banner warn" role="alert"><span>Couldn't load this month's totals: {summary.error}</span><button className="link" onClick={() => void summary.reload()}>Try again</button></div>}

      <section className="summary card" aria-label="This month">
        <h1 className="summary-label">Spent in {monthTitle(month)}</h1>
        <p className="summary-figure">{formatINR(spent)}</p>
        {plan ? (
          <>
            <div className="summary-meter" role="img" aria-label={`${pct}% of your budget used`}>
              <i className={spent > plan ? "over" : ""} style={{ width: `${Math.min(100, pct ?? 0)}%` }} />
            </div>
            <p className="summary-note">
              {spent > plan ? <b className="neg">{formatINR(spent - plan)} over</b> : <b>{formatINR(plan - spent)} left</b>} of your {formatINR(plan)} budget
            </p>
          </>
        ) : null}
        <dl className="summary-stats">
          <div><dt>Money in</dt><dd className="pos">{formatINR(income)}</dd></div>
          <div><dt>{s?.savedPct != null && s.savedPct >= 0 ? `Saved ${s.savedPct}%` : "Left over"}</dt><dd className={income - spent < 0 ? "neg" : ""}>{signedINR(income - spent, formatINR)}</dd></div>
          {s && <div><dt>Balance</dt><dd className={s.balancePaise < 0 ? "neg" : ""}>{signedINR(s.balancePaise, formatINR)}</dd></div>}
        </dl>
        {safeReady && <SafeToSpendCard safe={safeToSpend({ today, budgetPaise: plan, incomePaise: income, spentPaise: spent, bills })} />}
      </section>

      <nav className="quick" aria-label="Quick actions">
        <Link to="/analytics"><i><ChartPie size={22} aria-hidden /></i>Charts</Link>
        <Link to="/import"><i><Upload size={22} aria-hidden /></i>Import</Link>
        <Link to="/budgets"><i><PiggyBank size={22} aria-hidden /></i>Budgets</Link>
        <Link to="/subscriptions"><i><Repeat size={22} aria-hidden /></i>Bills</Link>
      </nav>

      {(review.data?.length ?? 0) > 0 && (
        <div className="banner warn" role="status">
          <span><b>{review.data!.length}</b> {review.data!.length === 1 ? "transaction needs" : "transactions need"} a category. </span>
          <Link to="/transactions?needsReview=true">Review them <ArrowRight size={13} style={{ verticalAlign: "-2px", marginLeft: 4 }} /></Link>
        </div>
      )}

      {coming.length > 0 && (
        <section className="sheet" aria-label="Coming up">
          <div className="sheet-head"><h2>Coming up</h2><Link to="/subscriptions" className="small">Bills</Link></div>
          {coming.map((c) => (
            <div key={c.key} className="between list-row">
              <span className="coming-name">{c.emi ? <HandCoins size={15} aria-label="Loan payment" /> : <Repeat size={15} aria-label="Renewal" />}<span>{c.name}<br /><span className="muted small">{formatDate(c.date)}</span></span></span>
              <strong>{formatINR(c.amountPaise)}</strong>
            </div>
          ))}
        </section>
      )}

      {(recent.data?.items.length ?? 0) > 0 && (
        <section className="sheet">
          <div className="sheet-head"><h2>Recent</h2><Link to="/transactions" className="small">All</Link></div>
          {recent.data!.items.map((t) => (
            <div key={t.id} className="between list-row">
              <span>{displayName(t.description)}<br /><span className="muted small">{formatDate(t.date)} <SourceBadge type={t.sourceType} /></span></span>
              <strong className={t.amountPaise < 0 ? "neg" : "pos"}>{t.amountPaise < 0 ? "−" : "+"}{formatINR(Math.abs(t.amountPaise))}</strong>
            </div>
          ))}
        </section>
      )}

      {segments.length > 0 && (
        <section className="sheet" aria-label="Where it went">
          <div className="sheet-head"><h2>Where it went</h2><Link to="/analytics" className="small">Charts</Link></div>
          <ul className="spend-list">
            {segments.slice(0, 3).map((p) => (
              <li key={p.key}>
                <span className="between"><span>{p.name}</span><b>{formatINR(p.amountPaise)}</b></span>
                <span className="spend-bar" aria-hidden><i style={{ width: `${(p.amountPaise / spent) * 100}%`, background: p.color }} /></span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <WeekTrend today={today} categories={categories.data ?? []} />

      {report.data && report.data.insights.length > 0 && (
        <section className="sheet" aria-label="Insights">
          <div className="sheet-head"><h2>Worth a look</h2><Link to="/analytics" className="small">All insights and charts</Link></div>
          <InsightList insights={report.data.insights.slice(0, 2)} />
        </section>
      )}

      {worth.data && (
        <section className="sheet wealth" aria-label="Net worth">
          <Link to="/net-worth" className="wealth-main">
            <span className="muted small">Net worth</span>
            <strong><CountUp value={worth.data.netWorthPaise} format={(n) => (n < 0 ? "−" : "") + formatINR(Math.abs(n))} /></strong>
            <span className="small">See the breakdown <ArrowRight size={13} aria-hidden style={{ verticalAlign: "-2px" }} /></span>
          </Link>
          <div>
            <span className="muted small">Bank and cash</span>
            <strong>{formatINR(worth.data.assetsPaise - worth.data.investmentsPaise)}</strong>
          </div>
          <Link to="/investments" className="wealth-cell">
            <span className="muted small">Investments</span>
            <strong>{formatINR(worth.data.investmentsPaise)}</strong>
            {(holdings.data?.summary.gainPct ?? null) !== null && holdings.data!.summary.investedPaise > 0 && (
              <span className={`small ${holdings.data!.summary.gainPaise >= 0 ? "pos" : "neg"}`}>{holdings.data!.summary.gainPaise >= 0 ? "+" : "−"}{Math.abs(holdings.data!.summary.gainPct!)}% overall</span>
            )}
          </Link>
          <div>
            <span className="muted small">You owe</span>
            <strong className={worth.data.liabilitiesPaise > 0 ? "neg" : ""}>{formatINR(worth.data.liabilitiesPaise)}</strong>
          </div>
        </section>
      )}

      <section className="sheet">
        <div className="sheet-head"><h2>Budgets</h2><Link to="/budgets" className="small">{(budgets.data?.length ?? 0) > 3 ? "All" : "Edit"}</Link></div>
        {pressure.length ? (
          pressure.map((b) => {
            const c = catById(b.categoryId);
            const over = b.spentPaise > b.limitPaise;
            const p = b.limitPaise ? Math.min(100, (b.spentPaise / b.limitPaise) * 100) : 0;
            return (
              <div key={b.categoryId} className="bar-row">
                <div className="between">
                  <span className="cat-label"><CategoryIcon name={c?.name} icon={c?.icon} color={c?.color} size={24} />{c?.name}</span>
                  <span className="small muted">{formatINR(b.spentPaise)} of {formatINR(b.limitPaise)} {over ? <span className="stamp over">OVER</span> : p >= 100 ? <span className="stamp ok">LIMIT REACHED</span> : p >= 80 ? <span className="stamp warn">NEAR</span> : null}</span>
                </div>
                <div className="ink"><Draw pct={p} className={over ? "over" : p >= 80 ? "warn" : ""} /></div>
              </div>
            );
          })
        ) : (
          <p className="muted">No budgets for this month. <Link to="/budgets">Set limits</Link> or let Kaasu suggest them from your last three months.</p>
        )}
      </section>
    </>
  );
}
