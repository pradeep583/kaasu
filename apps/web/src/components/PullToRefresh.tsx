import { useEffect, useRef } from "react";
import { RefreshCw } from "lucide-react";

const TRIGGER = 72;

/** Pull down from the top of a page to reload it. The indicator is moved directly, so dragging never re-renders React. */
export function PullToRefresh({ onRefresh }: { onRefresh: () => void }) {
  const dot = useRef<HTMLDivElement>(null);
  const refresh = useRef(onRefresh);
  refresh.current = onRefresh;

  useEffect(() => {
    let start: { x: number; y: number } | null = null;
    let pull = 0;
    const draw = (distance: number, settle = false) => {
      const el = dot.current;
      if (!el) return;
      el.classList.toggle("settle", settle);
      el.style.transform = `translate(-50%, ${distance}px) rotate(${distance * 3.2}deg)`;
      el.style.opacity = String(Math.min(1, distance / TRIGGER));
    };
    const down = (e: TouchEvent) => {
      const blocked = window.scrollY > 0 || document.body.style.overflow === "hidden" || (e.target as Element).closest(".sheet-layer, .cmd-backdrop");
      start = blocked ? null : { x: e.touches[0]!.clientX, y: e.touches[0]!.clientY };
      pull = 0;
    };
    const move = (e: TouchEvent) => {
      if (!start) return;
      const dy = e.touches[0]!.clientY - start.y;
      if (window.scrollY > 0 || Math.abs(e.touches[0]!.clientX - start.x) > Math.max(24, dy)) {
        start = null;
        return draw(0, true);
      }
      pull = Math.max(0, Math.min(110, dy * 0.5));
      draw(pull);
    };
    const up = () => {
      if (start && pull >= TRIGGER) refresh.current();
      start = null;
      pull = 0;
      draw(0, true);
    };
    window.addEventListener("touchstart", down, { passive: true });
    window.addEventListener("touchmove", move, { passive: true });
    window.addEventListener("touchend", up);
    window.addEventListener("touchcancel", up);
    return () => {
      window.removeEventListener("touchstart", down);
      window.removeEventListener("touchmove", move);
      window.removeEventListener("touchend", up);
      window.removeEventListener("touchcancel", up);
    };
  }, []);

  return <div ref={dot} className="pull-dot" aria-hidden><RefreshCw size={20} /></div>;
}
