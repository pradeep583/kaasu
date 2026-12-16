import { PageSkeleton } from "../components/Skeleton";
import { Words } from "../components/Reveal";
import { Link } from "react-router-dom";
import { Banknote, CreditCard, Landmark, TrendingDown, TrendingUp, Wallet, type LucideIcon, HandCoins } from "lucide-react";
import { amountsHidden, formatINR, type NetWorthSummary } from "@fin/shared";
import { useApi } from "../lib/api";
import { CountUp } from "../components/motion";
import { EmptyState } from "../components/EmptyState";

const TYPE_ICON: Record<string, LucideIcon> = { BANK: Landmark, CREDIT_CARD: CreditCard, CASH: Banknote, WALLET: Wallet, INVESTMENT: TrendingUp };
const TYPE_LABEL: Record<string, string> = { BANK: "Bank", CREDIT_CARD: "Credit card", CASH: "Cash", WALLET: "Wallet", INVESTMENT: "Investment account" };

const signed = (p: number) => (p > 0 ? "+" : p < 0 ? "−" : "") + formatINR(Math.abs(p));
const monthLabel = (m: string) => new Date(m + "-01T00:00:00Z").toLocaleDateString("en-IN", { month: "short", timeZone: "UTC" });
/** Short axis amounts: ₹1.2L, ₹45K. */
function short(p: number) {
  if (amountsHidden()) return "₹••";
  const r = Math.abs(p) / 100, sign = p < 0 ? "−" : "";
  if (r >= 1e7) return `${sign}₹${+(r / 1e7).toFixed(1)}Cr`;
  if (r >= 1e5) return `${sign}₹${+(r / 1e5).toFixed(1)}L`;
  if (r >= 1e3) return `${sign}₹${+(r / 1e3).toFixed(0)}K`;
  return `${sign}₹${Math.round(r)}`;
}

function HistoryChart({ history }: { history: NetWorthSummary["history"] }) {
  const W = 640, H = 220, L = 54, R = 16, T = 16, B = 30;
  const vals = history.map((h) => h.balancePaise);
  let lo = Math.min(...vals), hi = Math.max(...vals);
  if (hi === lo) { hi += 100000; lo -= 100000; }
  const pad = (hi - lo) * 0.12; lo -= pad; hi += pad;
  const x = (i: number) => L + (history.length === 1 ? (W - L - R) / 2 : (i * (W - L - R)) / (history.length - 1));
  const y = (v: number) => T + ((hi - v) / (hi - lo)) * (H - T - B);
  const line = history.map((h, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(h.balancePaise).toFixed(1)}`).join(" ");
  const area = `${line} L${x(history.length - 1).toFixed(1)} ${H - B} L${x(0).toFixed(1)} ${H - B} Z`;
  const ticks = [lo + (hi - lo) * 0.1, (lo + hi) / 2, hi - (hi - lo) * 0.1];
  const last = history[history.length - 1];
  const summary = `Bank and cash balance by month end, from ${short(vals[0])} in ${monthLabel(history[0].month)} to ${short(last.balancePaise)} in ${monthLabel(last.month)}.`;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="nw-chart" role="img" aria-label={summary}>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} className="grid" />
          <text x={L - 8} y={y(t) + 4} textAnchor="end" className="tick">{short(t)}</text>
        </g>
      ))}
      {lo < 0 && hi > 0 && <line x1={L} x2={W - R} y1={y(0)} y2={y(0)} className="zero" />}
      <path d={area} className="area" />
      <path d={line} className="line" />
      {history.map((h, i) => (
        (i % 2 === (history.length - 1) % 2) && <text key={h.month} x={x(i)} y={H - 8} textAnchor="middle" className="tick">{monthLabel(h.month)}</text>
      ))}
      <circle cx={x(history.length - 1)} cy={y(last.balancePaise)} r="5" className="dot" />
    </svg>
  );
}

export function NetWorth() {
  const { data, error, reload } = useApi<NetWorthSummary>("/net-worth");
  if (!data) {
    return error
      ? <p className="error" role="alert">{error} <button type="button" className="link" onClick={() => void reload()}>Try again</button></p>
      : <PageSkeleton />;
  }

  const loans = data.loansPaise ?? 0;
  const empty = data.accounts.length === 0 && data.investmentsPaise === 0 && loans === 0;
  const total = data.assetsPaise + data.liabilitiesPaise;
  const aPct = total ? Math.round((data.assetsPaise / total) * 100) : 100;
  const change = data.accountChangePaise;

  return (
    <>
      <div className="page-head">
        <div><Words text="Net worth" /></div>
      </div>

      {empty ? (
        <EmptyState
          icon={<Landmark size={28} aria-hidden />}
          title="Nothing to add up yet"
          body="Add an account in Settings and import a statement, or add an investment. Your net worth appears here."
          action={<Link className="btn primary" to="/settings/accounts">Add an account</Link>}
        />
      ) : (
        <>
          <section className="sheet invest-hero" aria-label="Net worth summary">
            <div>
              <div className="muted small">Your net worth today</div>
              <div className="invest-total"><CountUp value={data.netWorthPaise} format={(n) => (n < 0 ? "−" : "") + formatINR(Math.abs(n))} /></div>
              {change !== null && (
                <div className={`gain ${change >= 0 ? "pos" : "neg"}`}>
                  {change >= 0 ? <TrendingUp size={16} aria-hidden /> : <TrendingDown size={16} aria-hidden />}
                  {signed(change)}<span className="muted small"> in bank and cash since last month</span>
                </div>
              )}
            </div>
            <div>
              <div className="alloc-strip" role="img" aria-label={`${aPct}% assets, ${100 - aPct}% liabilities`}>
                <i style={{ width: `${aPct}%`, background: "var(--credit)" }} />
                {data.liabilitiesPaise > 0 && <i style={{ width: `${100 - aPct}%`, background: "var(--stamp)" }} />}
              </div>
              <ul className="alloc-legend nw-legend">
                <li><i style={{ background: "var(--credit)" }} />What you have<b>{formatINR(data.assetsPaise)}</b></li>
                <li><i style={{ background: "var(--stamp)" }} />What you owe<b>{formatINR(data.liabilitiesPaise)}</b></li>
              </ul>
            </div>
          </section>

          <section className="sheet">
            <h2>Bank and cash over the last 12 months</h2>
            <HistoryChart history={data.history} />
            <p className="muted small">Month-end balance of your accounts. Investments are left out because Kaasu doesn't keep their past values.</p>
          </section>

          <section className="sheet holdings" aria-label="What makes up your net worth">
            {data.accounts.map((a) => {
              const Icon = TYPE_ICON[a.type] ?? Wallet;
              return (
                <div key={a.id} className="holding-row nw-row">
                  <span className="cat-tile" style={{ width: 34, height: 34, ["--tile" as string]: "var(--c1)" }} aria-hidden><Icon size={18} /></span>
                  <div className="holding-name"><b>{a.name}</b><span className="muted small">{TYPE_LABEL[a.type] ?? a.type}</span></div>
                  <div className={`holding-val ${a.balancePaise < 0 ? "neg" : ""}`}><b>{a.balancePaise < 0 ? "−" : ""}{formatINR(Math.abs(a.balancePaise))}</b>{a.balancePaise < 0 && <span className="small">owed</span>}</div>
                </div>
              );
            })}
            <div className="holding-row nw-row">
              <span className="cat-tile" style={{ width: 34, height: 34, ["--tile" as string]: "var(--c2)" }} aria-hidden><TrendingUp size={18} /></span>
              <div className="holding-name"><b>Investments</b><span className="muted small"><Link to="/investments">View holdings</Link></span></div>
              <div className="holding-val"><b>{formatINR(data.investmentsPaise)}</b></div>
            </div>
            {loans > 0 && (
              <div className="holding-row nw-row">
                <span className="cat-tile" style={{ width: 34, height: 34, ["--tile" as string]: "var(--c3)" }} aria-hidden><HandCoins size={18} /></span>
                <div className="holding-name"><b>Loans</b><span className="muted small"><Link to="/loans">View loans</Link></span></div>
                <div className="holding-val neg"><b>−{formatINR(loans)}</b><span className="small">owed</span></div>
              </div>
            )}
          </section>
        </>
      )}
    </>
  );
}
