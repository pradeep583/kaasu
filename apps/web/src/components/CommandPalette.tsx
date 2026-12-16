import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { useReducedMotion } from "../lib/motion";
import { ArrowLeft, ArrowRight, Plus, ChartPie, Target, Landmark, LayoutDashboard, LogOut, PiggyBank, ReceiptText, Repeat, Settings, TrendingUp, Upload, HandCoins } from "lucide-react";
import { formatINR, type Transaction, type TransactionPage } from "@fin/shared";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import { pushBackHandler } from "../lib/native";

interface Command { id: string; label: string; hint: string; amount?: string; icon: ReactNode; run: () => void }

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const { logout } = useAuth();
  const reduce = useReducedMotion();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [isTouch, setIsTouch] = useState(() => window.matchMedia("(pointer: coarse), (hover: none)").matches);
  const inputRef = useRef<HTMLInputElement>(null);
  const [found, setFound] = useState<Transaction[]>([]);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const mq = window.matchMedia("(pointer: coarse), (hover: none)");
    const onChange = () => setIsTouch(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const commands = useMemo<Command[]>(() => {
    const go = (to: string) => () => navigate(to);
    return [
      { id: "add", label: "Add a transaction", hint: "Cash, UPI or card", icon: <Plus size={17} />, run: go("/transactions?add=1") },
      { id: "dash", label: "Dashboard", hint: "Overview of this month", icon: <LayoutDashboard size={17} />, run: go("/") },
      { id: "goals", label: "Goals", hint: "Savings, streaks, splits", icon: <Target size={17} />, run: go("/goals") },
      { id: "an", label: "Analytics", hint: "Charts and insights", icon: <ChartPie size={17} />, run: go("/analytics") },
      { id: "import", label: "Import a bank statement", hint: "Upload a CSV", icon: <Upload size={17} />, run: go("/import") },
      { id: "txn", label: "Transactions", hint: "Review and categorize", icon: <ReceiptText size={17} />, run: go("/transactions") },
      { id: "bud", label: "Budgets", hint: "Set monthly limits", icon: <PiggyBank size={17} />, run: go("/budgets") },
      { id: "sub", label: "Subscriptions & recurring bills", hint: "What renews and when", icon: <Repeat size={17} />, run: go("/subscriptions") },
      { id: "loans", label: "Loans and EMIs", hint: "What is left to repay", icon: <HandCoins size={17} />, run: go("/loans") },
      { id: "inv", label: "Investments", hint: "Holdings and returns", icon: <TrendingUp size={17} />, run: go("/investments") },
      { id: "nw", label: "Net worth", hint: "What you own and owe", icon: <Landmark size={17} />, run: go("/net-worth") },
      { id: "set", label: "Settings", hint: "Accounts, export, delete", icon: <Settings size={17} />, run: go("/settings") },
      { id: "out", label: "Sign out", hint: "End this session", icon: <LogOut size={17} />, run: () => void logout() },
    ];
  }, [navigate, logout]);

  const term = query.trim();
  useEffect(() => {
    if (!open || term.length < 2) {
      setFound([]);
      return;
    }
    let stale = false;
    const t = window.setTimeout(() => {
      api<TransactionPage>(`/transactions?q=${encodeURIComponent(term)}&cursor=0&limit=8`)
        .then((r) => !stale && setFound(r.items))
        .catch(() => !stale && setFound([]));
    }, 200);
    return () => {
      stale = true;
      window.clearTimeout(t);
    };
  }, [term, open]);

  const pages = commands.filter((c) => `${c.label} ${c.hint}`.toLowerCase().includes(term.toLowerCase()));
  const matches: Command[] = found.map((t) => ({
    id: `t-${t.id}`,
    label: t.description,
    hint: new Date(`${t.date}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }),
    amount: `${t.amountPaise < 0 ? "−" : "+"}${formatINR(Math.abs(t.amountPaise))}`,
    icon: <ReceiptText size={17} />,
    run: () => navigate(`/transactions?q=${encodeURIComponent(t.description)}`),
  }));
  const results = [...matches, ...pages];

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setActive(0);
    const t = window.setTimeout(() => inputRef.current?.focus(), 0);
    const removeBack = pushBackHandler(() => onCloseRef.current());
    return () => {
      window.clearTimeout(t);
      removeBack();
    };
  }, [open]);

  useEffect(() => setActive(0), [query]);

  function onKey(e: React.KeyboardEvent) {
    if (e.key === "Escape") onClose();
    else if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, results.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
    else if (e.key === "Enter" && results[active]) { results[active].run(); onClose(); }
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="cmd-backdrop"
          onMouseDown={onClose}
          initial={reduce ? { opacity: 0 } : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduce ? 0.01 : 0.12 }}
        >
          <motion.div
            className="cmd"
            role="dialog"
            aria-modal="true"
            aria-label="Search"
            onMouseDown={(e) => e.stopPropagation()}
            onKeyDown={onKey}
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.98 }}
            animate={reduce ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.98 }}
            transition={reduce ? { duration: 0.01 } : { type: "tween", duration: 0.18 }}
          >
            <div className="cmd-head">
              <button type="button" className="icon-btn cmd-back" onClick={onClose} aria-label="Close search"><ArrowLeft size={22} aria-hidden /></button>
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Payments, pages, actions"
                aria-label="Search transactions and pages"
                enterKeyHint="search"
              />
            </div>
            <ul role="listbox">
              {results.map((c, i) => (
                <li key={c.id}>
                  {i === 0 && matches.length > 0 && <div className="cmd-section">Transactions</div>}
                  {i === matches.length && <div className="cmd-section">Pages and actions</div>}
                  <button
                    type="button"
                    role="option"
                    aria-selected={!isTouch && i === active}
                    onMouseEnter={() => setActive(i)}
                    onClick={() => {
                      c.run();
                      onClose();
                    }}
                  >
                    {c.icon}
                    <span className="cmd-row-text">
                      <span>{c.label}</span>
                      <span className="muted small">{c.hint}</span>
                    </span>
                    {c.amount && <span className="cmd-amt">{c.amount}</span>}
                  </button>
                </li>
              ))}
              {results.length === 0 && <li className="muted" style={{ padding: 14 }}>Nothing matches "{query}". Try a shop name, like swiggy or rent.</li>}
            </ul>
            {isTouch ? (
              <div className="cmd-foot"><span>Tap a page or action to open</span></div>
            ) : (
              <div className="cmd-foot">
                <span><kbd>↑</kbd> <kbd>↓</kbd> to move</span>
                <span><kbd>Enter</kbd> to open <ArrowRight size={12} style={{ verticalAlign: "-2px" }} /></span>
                <span><kbd>Esc</kbd> to close</span>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
