/** Short, non-bouncing transitions. */
export const SPRING_FAST = { type: "tween", duration: 0.15, ease: [0.2, 0, 0, 1] } as const;
export const SPRING_DEFAULT = { type: "tween", duration: 0.2, ease: [0.2, 0, 0, 1] } as const;

/** A money figure. Shown at its real value at once. */
export function CountUp({ value, format }: { value: number; format: (n: number) => string }) {
  return <span className="amt">{format(value)}</span>;
}

/** A bar segment. */
export function Draw({ pct, className, style }: { pct: number; className?: string; style?: React.CSSProperties; delay?: number }) {
  return <i className={className} style={{ ...style, width: `${pct}%` }} />;
}
