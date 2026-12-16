import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { useReducedMotion } from "../lib/motion";
import { AlertTriangle, CircleCheck, CircleX, Info, X } from "lucide-react";
import { SPRING_DEFAULT } from "./motion";

export type ToastType = "success" | "error" | "warning" | "info";

export interface ToastOptions {
  /** One short line. */
  message: string;
  type?: ToastType;
  /** One button, e.g. Undo. The toast closes when it is pressed. */
  action?: { label: string; onClick: () => void | Promise<void> };
  /** Milliseconds before it goes away on its own. Left out, it depends on the type. */
  duration?: number;
}
interface ToastItem extends ToastOptions { id: number; again: number }

const ICONS = { success: CircleCheck, error: CircleX, warning: AlertTriangle, info: Info };
// Errors stay long enough to read; a toast with Undo stays long enough to reach it.
const durationOf = (t: ToastOptions) => t.duration ?? (t.action ? 5000 : t.type === "error" ? 6000 : t.type === "warning" ? 4500 : 2500);

const ToastContext = createContext<{ toast: (t: ToastOptions) => void } | null>(null);

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used inside <ToastProvider>");
  return ctx.toast;
}

const MAX = 2;

function Toast({ item, onClose }: { item: ToastItem; onClose: () => void }) {
  const reduce = useReducedMotion();
  const duration = durationOf(item);
  const type = item.type ?? "success";
  const Icon = ICONS[type];
  // Slides in from whichever edge it sits on: the top on a phone, the bottom on a computer.
  const from = window.matchMedia?.("(max-width: 760px)").matches ? -1 : 1;
  const close = useRef(onClose);
  close.current = onClose;
  const [paused, setPaused] = useState(false);
  const left = useRef(duration);
  const started = useRef(Date.now());

  // Pausing (hover or focus) keeps the time that is left instead of restarting it.
  useEffect(() => {
    if (paused) return;
    started.current = Date.now();
    const t = window.setTimeout(() => close.current(), left.current);
    return () => {
      window.clearTimeout(t);
      left.current -= Date.now() - started.current;
    };
  }, [paused]);

  return (
    <motion.li
      layout={!reduce}
      className={`toast toast-${type}`}
      role={type === "error" ? "alert" : "status"}
      initial={reduce ? { opacity: 0 } : { opacity: 0, y: 20 * from, scale: 0.96 }}
      animate={reduce ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
      exit={reduce ? { opacity: 0 } : { opacity: 0, y: 12 * from, scale: 0.96 }}
      transition={reduce ? { duration: 0.12 } : SPRING_DEFAULT}
      drag={reduce ? false : "x"}
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={{ left: 0.1, right: 0.7 }}
      onDragEnd={(_, i) => (i.offset.x > 80 || i.velocity.x > 500) && onClose()}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <Icon className="toast-icon" size={18} aria-hidden />
      <span className="toast-msg" title={item.message}>{item.message}</span>
      {item.action && (
        <button
          type="button"
          className="toast-action"
          onClick={() => {
            onClose();
            void item.action!.onClick();
          }}
        >
          {item.action.label}
        </button>
      )}
      <button type="button" className="icon-btn toast-x" onClick={onClose} aria-label="Dismiss"><X size={16} aria-hidden /></button>
      {!reduce && <i className="toast-bar" style={{ animationDuration: `${duration}ms`, animationPlayState: paused ? "paused" : "running" }} aria-hidden />}
    </motion.li>
  );
}

export function ToastProvider({ children }: { children: ReactNode }) {
  // The first MAX are on screen; the others wait their turn.
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextId = useRef(1);
  const close = useCallback((id: number) => setItems((l) => l.filter((t) => t.id !== id)), []);
  const toast = useCallback((t: ToastOptions) => setItems((l) => {
    const same = l.findIndex((x) => x.message === t.message && (x.type ?? "success") === (t.type ?? "success"));
    // Said already: keep the one that's there, with its time starting again.
    if (same >= 0) return l.map((x, i) => (i === same ? { ...x, ...t, again: x.again + 1 } : x));
    return [...l, { ...t, id: nextId.current++, again: 0 }];
  }), []);
  const value = useMemo(() => ({ toast }), [toast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      {createPortal(
        <ol className="toasts" aria-label="Notifications">
          <AnimatePresence initial={false}>
            {items.slice(0, MAX).map((t) => <Toast key={`${t.id}.${t.again}`} item={t} onClose={() => close(t.id)} />)}
          </AnimatePresence>
        </ol>,
        document.body,
      )}
    </ToastContext.Provider>
  );
}
