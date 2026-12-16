import { Link } from "react-router-dom";
import { formatINR } from "@fin/shared";
import type { SafeToSpend } from "./safeToSpend";
import "./dashboard.css";

export function SafeToSpendCard({ safe }: { safe: SafeToSpend | null }) {
  if (!safe) {
    return (
      <div className="safe" role="group" aria-label="Safe to spend today">
        <p className="muted"><Link to="/budgets">Set a monthly budget</Link> or add your income to see what you can spend each day.</p>
      </div>
    );
  }
  const over = safe.leftPaise <= 0;
  const days = `${safe.daysLeft} ${safe.daysLeft === 1 ? "day" : "days"}`;
  const bills = safe.billsPaise > 0 ? `, after keeping ${formatINR(safe.billsPaise)} for bills` : "";
  return (
    <div className="safe" role="group" aria-label="Safe to spend today">
      <h2>Safe to spend today</h2>
      <p className={`safe-figure${over ? " neg" : ""}`}>{formatINR(safe.perDayPaise)}</p>
      <p className="muted">
        {over
          ? safe.basis === "budget"
            ? `Nothing left in your budget this month${safe.billsPaise > 0 ? ", counting bills still to come" : ""}.` // the amount over is just above
            : `You're ${formatINR(-safe.leftPaise)} over your income this month${safe.billsPaise > 0 ? ", counting bills still to come" : ""}.`
          : `${formatINR(safe.leftPaise)} left from your ${safe.basis === "budget" ? "budget" : "income"} for ${days}${bills}.`}
      </p>
    </div>
  );
}
