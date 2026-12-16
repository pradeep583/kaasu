import { useState } from "react";
import { motion } from "motion/react";
import { useReducedMotion } from "../../lib/motion";
import { formatINR } from "@fin/shared";
import type { DonutPart } from "./chart-math";

const R = 76;
const C = 2 * Math.PI * R;

/** Spending share by category. The list beside it carries every name and value, so color is never the only cue. */
export function Donut({ parts, totalPaise }: { parts: DonutPart[]; totalPaise: number }) {
  const [active, setActive] = useState<string | null>(null);
  const reduce = useReducedMotion();
  const picked = parts.find((p) => p.key === active);
  const gap = parts.length > 1 ? 2.5 : 0;
  let start = 0;

  return (
    <div className="donut-wrap">
      <div className="donut">
        <motion.svg viewBox="0 0 180 180" aria-hidden initial={reduce ? false : { rotate: -40, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }} transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}>
          <g transform="rotate(-90 90 90)">
            {parts.map((p) => {
              const len = totalPaise ? (p.amountPaise / totalPaise) * C : 0;
              const offset = start;
              start += len;
              return (
                <circle
                  key={p.key}
                  cx="90" cy="90" r={R} fill="none"
                  style={{ stroke: p.color }}
                  strokeWidth={active === p.key ? 24 : 18}
                  strokeDasharray={`${Math.max(0.5, len - gap)} ${C}`}
                  strokeDashoffset={-offset}
                  className={active && active !== p.key ? "dim" : ""}
                  onPointerEnter={() => setActive(p.key)}
                  onPointerLeave={() => setActive(null)}
                />
              );
            })}
          </g>
        </motion.svg>
        <div className="donut-center">
          <strong>{formatINR(picked?.amountPaise ?? totalPaise)}</strong>
          <span className="muted small">{picked ? `${picked.name}, ${picked.pct}%` : "spent"}</span>
        </div>
      </div>
      <ul className="donut-list">
        {parts.map((p) => (
          <li key={p.key} tabIndex={0} className={active === p.key ? "active" : ""} onPointerEnter={() => setActive(p.key)} onPointerLeave={() => setActive(null)} onFocus={() => setActive(p.key)} onBlur={() => setActive(null)}>
            <span className="swatch" style={{ background: p.color }} aria-hidden />
            <span className="donut-name">{p.name}</span>
            <span className="muted small">{p.pct}%</span>
            <strong>{formatINR(p.amountPaise)}</strong>
          </li>
        ))}
      </ul>
    </div>
  );
}
