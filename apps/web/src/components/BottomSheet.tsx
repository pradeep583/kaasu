import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useDragControls, useMotionValue } from "motion/react";
import { useReducedMotion } from "../lib/motion";
import { ArrowLeft, X } from "lucide-react";
import { pushBackHandler } from "../lib/native";

const WIDE = "(min-width: 760px)";
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Bottom sheet on phones (drag the handle down to dismiss), centered dialog on wide screens.
 * Rendered in a portal so a backdrop-filter ancestor cannot trap it. Escape and Android Back close it,
 * Tab stays inside, and focus returns to what opened it. Only transform and opacity animate, and the
 * slide is a `transform` so the browser can run it smoothly even while the app is busy.
 * With `full` it takes the whole phone screen, arrives from the side and has a Back arrow, like a new page.
 */
export function BottomSheet({ open, onClose, title, children, full = false }: { open: boolean; onClose: () => void; title: string; children: ReactNode; full?: boolean }) {
  const reduce = useReducedMotion();
  const panel = useRef<HTMLDivElement>(null);
  const backdrop = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const drag = useDragControls();
  const y = useMotionValue(0);
  const [wide, setWide] = useState(() => window.matchMedia(WIDE).matches);
  const titleId = useRef(`sheet-${Math.random().toString(36).slice(2, 8)}`).current;

  useEffect(() => {
    const mq = window.matchMedia(WIDE);
    const on = () => setWide(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);

  useEffect(() => {
    if (!open) return;
    y.set(0);
    const opener = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    // Wait for the slide to finish: focusing a field opens the keyboard, which makes the slide stutter.
    const t = window.setTimeout(() => {
      if (panel.current?.contains(document.activeElement)) return;
      (panel.current?.querySelector<HTMLElement>("[data-autofocus]") ?? panel.current?.querySelector<HTMLElement>("input, select, textarea") ?? panel.current)?.focus({ preventScroll: true });
    }, 380);

    const removeBack = pushBackHandler(() => onCloseRef.current());

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onCloseRef.current();
      } else if (e.key === "Tab" && panel.current) {
        const items = [...panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null);
        if (items.length === 0) return;
        const first = items[0]!;
        const last = items[items.length - 1]!;
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => {
      window.clearTimeout(t);
      removeBack();
      document.removeEventListener("keydown", onKey, true);
      document.body.style.overflow = prevOverflow;
      opener?.focus?.();
    };
  }, [open, y]);

  const enter = wide ? { opacity: 0, transform: "translate(0%, 20px)" } : { opacity: 1, transform: full ? "translate(100%, 0px)" : "translate(0%, 100%)" };
  const shown = { opacity: 1, transform: wide ? "translate(0%, 0px)" : full ? "translate(0%, 0px)" : "translate(0%, 0%)" };
  const draggable = !wide && !reduce && !full;
  const slide = reduce ? { duration: 0.12 } : { type: "tween" as const, duration: 0.36, ease: [0.32, 0.72, 0, 1] as [number, number, number, number] };
  const leave = { ...enter, transition: reduce ? slide : { ...slide, duration: 0.26 } };

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className={full ? "sheet-layer full" : "sheet-layer"}>
          <motion.div
            ref={backdrop}
            className="sheet-backdrop"
            onClick={onClose}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduce ? 0.12 : 0.2 }}
          />
          <motion.div
            className="sheet-move"
            initial={reduce ? { opacity: 0 } : enter}
            animate={reduce ? { opacity: 1 } : shown}
            exit={reduce ? { opacity: 0 } : leave}
            transition={slide}
          >
          <motion.div
            ref={panel}
            className="sheet-panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            tabIndex={-1}
            style={draggable ? { y } : undefined}
            drag={draggable ? "y" : false}
            dragControls={drag}
            dragListener={false}
            dragConstraints={{ top: 0 }}
            dragElastic={{ top: 0.08, bottom: 0.45 }}
            onDrag={(_, info) => {
              if (backdrop.current && info.offset.y > 0) {
                backdrop.current.style.opacity = String(Math.max(0.15, 1 - info.offset.y / 320));
              }
            }}
            onDragEnd={(_, info) => {
              if (info.offset.y > 100 || info.velocity.y > 500) {
                onClose();
              } else if (backdrop.current) {
                backdrop.current.style.opacity = "";
              }
            }}
          >
            {!full && <div className="sheet-grab" onPointerDown={(e) => !wide && drag.start(e)} aria-hidden><i /></div>}
            <header className="sheet-top">
              {full && <button type="button" className="icon-btn" onClick={onClose} aria-label="Back"><ArrowLeft size={22} aria-hidden /></button>}
              <h2 id={titleId}>{title}</h2>
              {!full && <button type="button" className="icon-btn" onClick={onClose} aria-label="Close"><X size={18} aria-hidden /></button>}
            </header>
            <div className="sheet-body">{children}</div>
          </motion.div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
