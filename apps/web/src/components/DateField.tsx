import { useState, type KeyboardEvent } from "react";
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, Clock } from "lucide-react";
import { iso, monthGrid, pad } from "./calendar";
import { Popup } from "./Popup";

interface Props {
  /** Same shapes as the browser's own date, month and time boxes. */
  value: string;
  onChange: (e: { target: { value: string } }) => void;
  min?: string;
  max?: string;
  /** Offers a "Clear" button, for dates you may leave out. */
  clearable?: boolean;
  "aria-label"?: string;
  "aria-invalid"?: boolean;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const monthName = (y: number, m: number) => new Date(y, m, 1).toLocaleDateString("en-IN", { month: "long", year: "numeric" });
const dayName = (d: string) => new Date(`${d}T00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
const today = () => { const n = new Date(); return iso(n.getFullYear(), n.getMonth(), n.getDate()); };
const within = (v: string, min?: string, max?: string) => (!min || v >= min) && (!max || v <= max);

function Field({ text, empty, icon: Icon, open, onOpen, label, invalid }: { text: string; empty: boolean; icon: typeof Clock; open: boolean; onOpen: () => void; label?: string; invalid?: boolean }) {
  return (
    <button type="button" className={`select-btn date-btn${empty ? " empty" : ""}`} aria-haspopup="dialog" aria-expanded={open} aria-invalid={invalid || undefined} aria-label={label ? `${label}: ${text}` : undefined} onClick={onOpen}>
      <Icon size={18} aria-hidden />
      <span className="select-value">{text}</span>
    </button>
  );
}

function arrows(e: KeyboardEvent<HTMLDivElement>) {
  const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
  if (!step) return;
  e.preventDefault();
  const items = [...e.currentTarget.querySelectorAll<HTMLButtonElement>("button")];
  items[items.indexOf(document.activeElement as HTMLButtonElement) + step]?.focus();
}

/** Year and twelve months. Used for choosing a month, and to jump far in the calendar. */
function Months({ year, setYear, value, min, max, onPick }: { year: number; setYear: (y: number) => void; value: string; min?: string; max?: string; onPick: (ym: string) => void }) {
  return (
    <>
      <div className="cal-bar">
        <button type="button" aria-label="Year before" onClick={() => setYear(year - 1)}><ChevronLeft size={22} aria-hidden /></button>
        <b aria-live="polite">{year}</b>
        <button type="button" aria-label="Year after" onClick={() => setYear(year + 1)}><ChevronRight size={22} aria-hidden /></button>
      </div>
      <div className="month-grid">
        {MONTHS.map((name, i) => {
          const ym = `${year}-${pad(i + 1)}`;
          return <button key={ym} type="button" aria-pressed={ym === value} data-autofocus={ym === value || undefined} disabled={!within(ym, min?.slice(0, 7), max?.slice(0, 7))} onClick={() => onPick(ym)}>{name}</button>;
        })}
      </div>
    </>
  );
}

function Calendar({ value, min, max, onPick }: { value: string; min?: string; max?: string; onPick: (d: string) => void }) {
  const start = value || today();
  const [view, setView] = useState({ y: Number(start.slice(0, 4)), m: Number(start.slice(5, 7)) - 1 });
  const [jump, setJump] = useState(false);
  const move = (by: number) => { const d = new Date(view.y, view.m + by, 1); setView({ y: d.getFullYear(), m: d.getMonth() }); };
  const yesterday = () => { const d = new Date(); d.setDate(d.getDate() - 1); return iso(d.getFullYear(), d.getMonth(), d.getDate()); };

  if (jump) return <Months year={view.y} setYear={(y) => setView({ ...view, y })} value={`${view.y}-${pad(view.m + 1)}`} min={min} max={max} onPick={(ym) => { setView({ y: view.y, m: Number(ym.slice(5)) - 1 }); setJump(false); }} />;
  return (
    <>
      <div className="cal-bar">
        <button type="button" aria-label="Month before" onClick={() => move(-1)}><ChevronLeft size={22} aria-hidden /></button>
        <button type="button" className="cal-title" onClick={() => setJump(true)}>{monthName(view.y, view.m)} <ChevronDown size={18} aria-hidden /></button>
        <button type="button" aria-label="Month after" onClick={() => move(1)}><ChevronRight size={22} aria-hidden /></button>
      </div>
      <div className="cal-grid" onKeyDown={arrows}>
        {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => <i key={i} aria-hidden>{d}</i>)}
        {monthGrid(view.y, view.m).map((d, i) => d
          ? <button key={d} type="button" aria-label={dayName(d)} aria-pressed={d === value} aria-current={d === today() ? "date" : undefined} data-autofocus={d === start || undefined} disabled={!within(d, min, max)} onClick={() => onPick(d)}>{Number(d.slice(8))}</button>
          : <span key={i} />)}
      </div>
      <div className="quick-days">
        {[["Yesterday", yesterday()], ["Today", today()]].filter(([, d]) => within(d!, min, max)).map(([name, d]) => <button key={name} type="button" onClick={() => onPick(d!)}>{name}</button>)}
      </div>
    </>
  );
}

export function DateField({ value, onChange, min, max, clearable, "aria-label": label, "aria-invalid": invalid }: Props) {
  const [open, setOpen] = useState(false);
  const pick = (v: string) => { setOpen(false); if (v !== value) onChange({ target: { value: v } }); };
  return (
    <>
      <Field text={value ? dayName(value) : "Pick a date"} empty={!value} icon={CalendarDays} open={open} onOpen={() => setOpen(true)} label={label} invalid={invalid} />
      {open && (
        <Popup title={label ?? "Date"} onClose={() => setOpen(false)}>
          <Calendar value={value} min={min} max={max} onPick={pick} />
          {clearable && value && <div className="pop-actions"><button type="button" onClick={() => pick("")}>No date</button></div>}
        </Popup>
      )}
    </>
  );
}

export function MonthField({ value, onChange, min, max, "aria-label": label }: Props) {
  const [open, setOpen] = useState(false);
  const [year, setYear] = useState(0);
  const ym = value || today().slice(0, 7);
  return (
    <>
      <Field text={monthName(Number(ym.slice(0, 4)), Number(ym.slice(5)) - 1)} empty={false} icon={CalendarDays} open={open} onOpen={() => { setYear(Number(ym.slice(0, 4))); setOpen(true); }} label={label} />
      {open && (
        <Popup title={label ?? "Month"} onClose={() => setOpen(false)}>
          <Months year={year} setYear={setYear} value={ym} min={min} max={max} onPick={(v) => { setOpen(false); if (v !== value) onChange({ target: { value: v } }); }} />
        </Popup>
      )}
    </>
  );
}

export function TimeField({ value, onChange, "aria-label": label }: Props) {
  const [open, setOpen] = useState(false);
  const [t, setT] = useState({ h: 12, m: 0, pm: false });
  const show = () => {
    const n = new Date();
    const [h, m] = value ? value.split(":").map(Number) as [number, number] : [n.getHours(), Math.floor(n.getMinutes() / 5) * 5];
    setT({ h: h % 12 || 12, m, pm: h >= 12 });
    setOpen(true);
  };
  const pick = (v: string) => { setOpen(false); onChange({ target: { value: v } }); };
  const text = value ? new Date(`2000-01-01T${value}`).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" }) : "No time";
  const minutes = [...new Set([...Array.from({ length: 12 }, (_, i) => i * 5), t.m])].sort((a, b) => a - b);
  return (
    <>
      <Field text={text} empty={!value} icon={Clock} open={open} onOpen={show} label={label} />
      {open && (
        <Popup title={label ?? "Time"} onClose={() => setOpen(false)}>
          <p className="time-label">Hour</p>
          <div className="month-grid six">
            {Array.from({ length: 12 }, (_, i) => i + 1).map((h) => <button key={h} type="button" aria-pressed={h === t.h} data-autofocus={h === t.h || undefined} onClick={() => setT({ ...t, h })}>{h}</button>)}
          </div>
          <p className="time-label">Minutes</p>
          <div className="month-grid six">
            {minutes.map((m) => <button key={m} type="button" aria-pressed={m === t.m} onClick={() => setT({ ...t, m })}>{pad(m)}</button>)}
          </div>
          <div className="quick-days">
            {[false, true].map((pm) => <button key={String(pm)} type="button" aria-pressed={pm === t.pm} onClick={() => setT({ ...t, pm })} style={pm === t.pm ? { background: "var(--bank)", color: "var(--on-bank)" } : undefined}>{pm ? "PM" : "AM"}</button>)}
          </div>
          <div className="pop-actions">
            {value && <button type="button" onClick={() => pick("")}>No time</button>}
            <button type="button" className="primary" onClick={() => pick(`${pad((t.h % 12) + (t.pm ? 12 : 0))}:${pad(t.m)}`)}>Set time</button>
          </div>
        </Popup>
      )}
    </>
  );
}
