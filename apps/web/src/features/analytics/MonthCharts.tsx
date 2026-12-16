import { useState } from "react";
import { motion } from "motion/react";
import { useReducedMotion } from "../../lib/motion";
import { formatINR, type MonthPoint } from "@fin/shared";
import { compactINR, longMonth, niceTicks, shortMonth, signedINR } from "./chart-math";
import { useWidth } from "./useWidth";

const H = 220;
const PAD = { top: 10, bottom: 26, left: 48, right: 8 };

function frame(width: number, min: number, max: number, count: number) {
  const ticks = niceTicks(min, max);
  const lo = ticks[0]!;
  const hi = ticks.at(-1)! || 1;
  const y = (v: number) => PAD.top + ((hi - v) / (hi - lo || 1)) * (H - PAD.top - PAD.bottom);
  const band = (width - PAD.left - PAD.right) / count;
  const x = (i: number) => PAD.left + band * (i + 0.5);
  return { ticks, y, x, band };
}

function Axes({ width, f, points }: { width: number; f: ReturnType<typeof frame>; points: MonthPoint[] }) {
  return (
    <>
      {f.ticks.map((t) => (
        <g key={t}>
          <line x1={PAD.left} x2={width - PAD.right} y1={f.y(t)} y2={f.y(t)} className={t === 0 ? "base" : "grid"} />
          <text x={PAD.left - 8} y={f.y(t) + 4} textAnchor="end" className="tick">{compactINR(t)}</text>
        </g>
      ))}
      {points.map((p, i) => (
        <text key={p.month} x={f.x(i)} y={H - 8} textAnchor="middle" className="tick">{shortMonth(p.month)}</text>
      ))}
    </>
  );
}

/** A bar with a rounded top that sits flat on the baseline. */
function barPath(x: number, w: number, top: number, base: number) {
  const r = Math.min(4, w / 2, base - top);
  return `M${x},${base}V${top + r}Q${x},${top} ${x + r},${top}H${x + w - r}Q${x + w},${top} ${x + w},${top + r}V${base}Z`;
}

export function IncomeExpenseBars({ points }: { points: MonthPoint[] }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  const reduce = useReducedMotion();
  const f = frame(width, 0, Math.max(...points.flatMap((p) => [p.incomePaise, p.expensePaise])), points.length);
  const w = Math.max(4, Math.min(22, f.band * 0.32));
  const shown = points[active ?? points.length - 1]!;

  return (
    <div>
      <div className="chart-legend">
        <span><span className="swatch" style={{ background: "var(--viz-1)" }} />Money in</span>
        <span><span className="swatch" style={{ background: "var(--viz-2)" }} />Money out</span>
      </div>
      <div ref={ref} className="chart">
        <svg width={width} height={H} role="group" aria-label="Money in and out for the last six months">
          <Axes width={width} f={f} points={points} />
          {points.map((p, i) => (
            <g key={p.month} className={active !== null && active !== i ? "dim" : ""}>
              {([["incomePaise", -w - 1, "var(--viz-1)"], ["expensePaise", 1, "var(--viz-2)"]] as const).map(([key, dx, color]) =>
                p[key] > 0 ? (
                  <motion.path key={key} d={barPath(f.x(i) + dx, w, f.y(p[key]), f.y(0))} style={{ fill: color, originY: 1 }} initial={reduce ? false : { scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ duration: 0.25, delay: i * 0.008, ease: [0.22, 1, 0.36, 1] }} />
                ) : null,
              )}
              <rect
                x={f.x(i) - f.band / 2} y={0} width={f.band} height={H} fill="transparent" tabIndex={0}
                aria-label={`${longMonth(p.month)}: in ${formatINR(p.incomePaise)}, out ${formatINR(p.expensePaise)}`}
                onPointerEnter={() => setActive(i)} onPointerLeave={() => setActive(null)} onFocus={() => setActive(i)} onBlur={() => setActive(null)}
              />
            </g>
          ))}
        </svg>
      </div>
      <p className="chart-readout" aria-live="polite">
        <b>{longMonth(shown.month)}</b>
        <span>In {formatINR(shown.incomePaise)}</span>
        <span>Out {formatINR(shown.expensePaise)}</span>
      </p>
    </div>
  );
}

/** What was left over each month. One series, so the heading names it and there is no legend. */
export function SavedLine({ points }: { points: MonthPoint[] }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  const reduce = useReducedMotion();
  const saved = points.map((p) => p.incomePaise - p.expensePaise);
  const f = frame(width, Math.min(...saved), Math.max(...saved), points.length);
  const i = active ?? points.length - 1;
  const d = saved.map((v, n) => `${n ? "L" : "M"}${f.x(n)},${f.y(v)}`).join("");

  return (
    <div>
      <div ref={ref} className="chart">
        <svg width={width} height={H} role="group" aria-label="Amount left over each month">
          <Axes width={width} f={f} points={points} />
          {active !== null && <line x1={f.x(i)} x2={f.x(i)} y1={PAD.top} y2={H - PAD.bottom} className="crosshair" />}
          <motion.path d={d} className="line" initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }} />
          {saved.map((v, n) => (
            <g key={points[n]!.month}>
              <circle cx={f.x(n)} cy={f.y(v)} r={n === i ? 5.5 : 4} className="point" />
              <rect
                x={f.x(n) - f.band / 2} y={0} width={f.band} height={H} fill="transparent" tabIndex={0}
                aria-label={`${longMonth(points[n]!.month)}: ${v < 0 ? "short by" : "left over"} ${formatINR(Math.abs(v))}`}
                onPointerEnter={() => setActive(n)} onPointerLeave={() => setActive(null)} onFocus={() => setActive(n)} onBlur={() => setActive(null)}
              />
            </g>
          ))}
        </svg>
      </div>
      <p className="chart-readout" aria-live="polite">
        <b>{longMonth(points[i]!.month)}</b>
        <span>{saved[i]! < 0 ? "Short by" : "Left over"} {formatINR(Math.abs(saved[i]!))}</span>
      </p>
    </div>
  );
}

export function TrendTable({ points }: { points: MonthPoint[] }) {
  return (
    <details className="chart-table">
      <summary>Show these months as a table</summary>
      <table>
        <thead><tr><th scope="col">Month</th><th scope="col">Money in</th><th scope="col">Money out</th><th scope="col">Left over</th></tr></thead>
        <tbody>
          {points.map((p) => (
            <tr key={p.month}>
              <th scope="row">{longMonth(p.month)}</th>
              <td>{formatINR(p.incomePaise)}</td>
              <td>{formatINR(p.expensePaise)}</td>
              <td>{signedINR(p.incomePaise - p.expensePaise, formatINR)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}
