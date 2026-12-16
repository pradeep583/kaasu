import { PageSkeleton } from "../components/Skeleton";
import { Select } from "../components/Select";
import { Words } from "../components/Reveal";
import { useState, type FormEvent } from "react";
import { Coins, Gem, Landmark, LineChart, PieChart, Pencil, Plus, Trash2, TrendingDown, TrendingUp, Bitcoin, Wallet, type LucideIcon } from "lucide-react";
import { ASSET_CLASSES, ASSET_CLASS_LABELS, formatINR, type AssetClass, type Holding, type InvestmentSummary } from "@fin/shared";
import { api, useApi } from "../lib/api";
import { CountUp, Draw } from "../components/motion";
import { EmptyState } from "../components/EmptyState";
import { MoneyInput } from "../components/MoneyInput";
import { askConfirm } from "../components/Dialog";

const CLASS_ICON: Record<AssetClass, LucideIcon> = { EQUITY: LineChart, MUTUAL_FUND: PieChart, FIXED_INCOME: Landmark, GOLD: Gem, CRYPTO: Bitcoin, OTHER: Wallet };
const CLASS_HUE: Record<AssetClass, number> = { EQUITY: 1, MUTUAL_FUND: 2, FIXED_INCOME: 4, GOLD: 5, CRYPTO: 6, OTHER: 8 };

const rupees = (paise: number) => String(paise / 100);
const toPaise = (v: string) => Math.round(Number(v.replace(/,/g, "")) * 100);
const signed = (paise: number) => (paise > 0 ? "+" : paise < 0 ? "−" : "") + formatINR(Math.abs(paise));

function HoldingForm({ initial, onSaved, onCancel }: { initial?: Holding; onSaved: () => void; onCancel: () => void }) {
  const [name, setName] = useState(initial?.name ?? "");
  const [assetClass, setAssetClass] = useState<AssetClass>(initial?.assetClass ?? "EQUITY");
  const [invested, setInvested] = useState(initial ? rupees(initial.investedPaise) : "");
  const [current, setCurrent] = useState(initial ? rupees(initial.currentValuePaise) : "");
  const [qty, setQty] = useState(initial?.quantity != null ? String(initial.quantity) : "");
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const inv = toPaise(invested), cur = toPaise(current);
    if (!Number.isFinite(inv) || !Number.isFinite(cur) || inv < 0 || cur < 0) return setError("Enter amounts in rupees, like 25000.");
    const q = qty.trim() === "" ? null : Number(qty);
    if (q !== null && !(q > 0)) return setError("Units must be a number above zero, or left empty.");
    setError(null);
    try {
      const body = { name, assetClass, investedPaise: inv, currentValuePaise: cur, quantity: q };
      if (initial) await api(`/holdings/${initial.id}`, { method: "PATCH", body });
      else await api("/holdings", { method: "POST", body });
      onSaved();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <form className="sheet holding-form" onSubmit={submit}>
      <h2>{initial ? "Update holding" : "Add a holding"}</h2>
      <label>Name<input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Nifty 50 index fund" required maxLength={120} /></label>
      <label>Type
        <Select value={assetClass} onChange={(e) => setAssetClass(e.target.value as AssetClass)}>
          {ASSET_CLASSES.map((c) => <option key={c} value={c}>{ASSET_CLASS_LABELS[c]}</option>)}
        </Select>
      </label>
      <label>Amount you put in (₹)<MoneyInput value={invested} onChange={(e) => setInvested(e.target.value)} placeholder="50000" required /></label>
      <label>Worth today (₹)<MoneyInput value={current} onChange={(e) => setCurrent(e.target.value)} placeholder="58200" required /></label>
      <label>Units <span className="muted small">(optional)</span><input inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} placeholder="124.5" /></label>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="row">
        <button className="primary">{initial ? "Save changes" : "Add holding"}</button>
        <button type="button" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}

export function Investments() {
  const data = useApi<{ holdings: Holding[]; summary: InvestmentSummary }>("/holdings");
  const [editing, setEditing] = useState<Holding | "new" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const holdings = data.data?.holdings ?? [];
  const s = data.data?.summary;

  async function remove(h: Holding) {
    if (!(await askConfirm({ title: `Remove ${h.name}?`, body: "This only removes it from Kaasu.", yes: "Remove", danger: true }))) return;
    try {
      await api(`/holdings/${h.id}`, { method: "DELETE" });
      void data.reload();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  const saved = () => { setEditing(null); void data.reload(); };
  const up = (s?.gainPaise ?? 0) >= 0;

  return (
    <>
      <div className="page-head">
        <div><Words text="Investments" /></div>
        <button className="primary" onClick={() => setEditing("new")}><Plus size={16} aria-hidden />Add holding</button>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {editing && <HoldingForm initial={editing === "new" ? undefined : editing} onSaved={saved} onCancel={() => setEditing(null)} />}

      {data.loading && !data.data ? <PageSkeleton /> : holdings.length === 0 && !editing ? (
        <EmptyState
          icon={<Coins size={28} aria-hidden />}
          title="No holdings yet"
          body="Add a mutual fund, some shares, an FD or gold. You enter what you put in and what it's worth today."
          action={<button className="primary" onClick={() => setEditing("new")}><Plus size={16} aria-hidden />Add your first holding</button>}
        />
      ) : s && holdings.length > 0 && (
        <>
          <section className="sheet invest-hero" aria-label="Portfolio summary">
            <div>
              <div className="muted small">Worth today</div>
              <div className="invest-total"><CountUp value={s.currentValuePaise} format={formatINR} /></div>
              <div className={`gain ${up ? "pos" : "neg"}`}>
                {up ? <TrendingUp size={16} aria-hidden /> : <TrendingDown size={16} aria-hidden />}
                {signed(s.gainPaise)}{s.gainPct !== null && ` (${s.gainPct > 0 ? "+" : ""}${s.gainPct}%)`}
                <span className="muted small"> on {formatINR(s.investedPaise)} put in</span>
              </div>
            </div>
            <div className="alloc" role="img" aria-label={"Allocation: " + s.allocation.map((a) => `${ASSET_CLASS_LABELS[a.assetClass]} ${a.pct}%`).join(", ")}>
              <div className="alloc-strip">
                {s.allocation.map((a, i) => <Draw key={a.assetClass} pct={a.pct} delay={i * 0.06} style={{ background: `var(--c${CLASS_HUE[a.assetClass]})` }} />)}
              </div>
              <ul className="alloc-legend">
                {s.allocation.map((a) => (
                  <li key={a.assetClass}><i style={{ background: `var(--c${CLASS_HUE[a.assetClass]})` }} />{ASSET_CLASS_LABELS[a.assetClass]}<b>{a.pct}%</b></li>
                ))}
              </ul>
            </div>
          </section>

          <div className="sheet holdings">
            {holdings.map((h) => {
              const Icon = CLASS_ICON[h.assetClass];
              const gain = h.currentValuePaise - h.investedPaise;
              const pct = h.investedPaise > 0 ? Math.round((gain / h.investedPaise) * 1000) / 10 : null;
              return (
                <div key={h.id} className="holding-row">
                  <span className="cat-tile" style={{ width: 34, height: 34, ["--tile" as string]: `var(--c${CLASS_HUE[h.assetClass]})` }} aria-hidden><Icon size={18} /></span>
                  <div className="holding-name">
                    <b>{h.name}</b>
                    <span className="muted small">{ASSET_CLASS_LABELS[h.assetClass]}{h.quantity != null && ` · ${h.quantity} units`} · updated {new Date(h.valueUpdatedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</span>
                  </div>
                  <div className="holding-val">
                    <b>{formatINR(h.currentValuePaise)}</b>
                    <span className={`small ${gain >= 0 ? "pos" : "neg"}`}>{signed(gain)}{pct !== null && ` (${pct > 0 ? "+" : ""}${pct}%)`}</span>
                  </div>
                  <div className="row tight">
                    <button className="icon-btn" onClick={() => setEditing(h)} aria-label={`Edit ${h.name}`}><Pencil size={16} aria-hidden /></button>
                    <button className="icon-btn" onClick={() => void remove(h)} aria-label={`Remove ${h.name}`}><Trash2 size={16} aria-hidden /></button>
                  </div>
                </div>
              );
            })}
          </div>
          <p className="muted small">Values are what you enter, not live prices. Update them when you check your statement.</p>
        </>
      )}
    </>
  );
}
