import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { formatINR } from "@fin/shared";
import "./celebration.css";

const LASTS = 1900;

/** A coin drops into a ring that fills while the saved amount counts up. Tap to skip. */
export function GoalCelebration({ name, savedPaise, onDone }: { name: string; savedPaise: number; onDone: () => void }) {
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
    </div>,
    document.body,
  );
}
