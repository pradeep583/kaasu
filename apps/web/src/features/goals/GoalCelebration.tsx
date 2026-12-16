import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { formatINR } from "@fin/shared";
import { localToday } from "../../lib/format";
import "./celebration.css";

const LASTS = 2300;

/** A coin drops into a ring that fills while the saved amount counts up. Tap to skip. */
/** How it went, in a few words, when there was a target date. */
export function finishNote(deadline: string | null | undefined, today: string): string | null {
  if (!deadline) return null;
  const days = Math.round((Date.parse(`${deadline}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
  if (days > 0) return `${days} ${days === 1 ? "day" : "days"} ahead of your date`;
  if (days === 0) return "Right on your date";
  return `${-days} ${days === -1 ? "day" : "days"} after your date. Still done`;
}

export function GoalCelebration({ name, savedPaise, deadline, onDone }: { name: string; savedPaise: number; deadline?: string | null; onDone: () => void }) {
  const note = finishNote(deadline, localToday());
  const [shown, setShown] = useState(0);

  useEffect(() => {
    const started = performance.now();
    let frame = requestAnimationFrame(function count(now) {
      const t = Math.min(1, Math.max(0, now - started - 300) / 900);
      setShown(Math.round((savedPaise / 100) * (1 - (1 - t) ** 3)) * 100);
      if (t < 1) frame = requestAnimationFrame(count);
    });
    const end = window.setTimeout(onDone, LASTS);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(end);
    };
  }, [savedPaise]);

  return createPortal(
    <div className="celebrate" role="status" onClick={onDone}>
      <div className="celebrate-ring" aria-hidden>
        <svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="52" /><circle className="fill" cx="60" cy="60" r="52" pathLength="100" /></svg>
        <span className="celebrate-coin">₹</span>
      </div>
      <b className="celebrate-sum" aria-hidden>{formatINR(shown)}</b>
      <p>You reached “{name}”<span className="sr-only">, {formatINR(savedPaise)} saved</span></p>
      {note && <p className="celebrate-note">{note}</p>}
    </div>,
    document.body,
  );
}
