import { motion } from "motion/react";
import { useReducedMotion } from "../../lib/motion";

export function ProgressRing({ pct, size = 76, label, children }: { pct: number; size?: number; label: string; children?: React.ReactNode }) {
  const reduce = useReducedMotion();
  const stroke = 8;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className={`ring${pct >= 100 ? " done" : ""}`} style={{ width: size, height: size }} role="img" aria-label={label}>
      <svg width={size} height={size} aria-hidden>
        <circle className="track" cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} />
        <motion.circle
          className="value" cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} strokeDasharray={c}
          initial={reduce ? false : { strokeDashoffset: c }}
          animate={{ strokeDashoffset: c * (1 - Math.min(100, pct) / 100), opacity: pct > 0 ? 1 : 0 }}
          transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
        />
      </svg>
      <span aria-hidden>{children ?? `${pct}%`}</span>
    </div>
  );
}
