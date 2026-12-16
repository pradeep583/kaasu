import { Link } from "react-router-dom";
import { CalendarClock, Copy, Gauge, Lightbulb, PartyPopper, TrendingUp, Zap } from "lucide-react";
import { maskText, type Insight, type InsightKind } from "@fin/shared";

const ICONS: Record<InsightKind, typeof Gauge> = { budget: Gauge, duplicate: Copy, unusual: Zap, "price-hike": TrendingUp, upcoming: CalendarClock, tip: Lightbulb };
const SEVERITY_LABEL = { critical: "Urgent", warning: "Check this", info: "For your information", good: "Good news" };

export function InsightList({ insights }: { insights: Insight[] }) {
  if (!insights.length) return <p className="muted">Nothing needs your attention. Insights appear as you add transactions and set budgets.</p>;
  return (
    <ul className="insight-list">
      {insights.map((i) => {
        const Icon = i.severity === "good" ? PartyPopper : ICONS[i.kind];
        return (
          <li key={i.id} className={`insight ${i.severity}`}>
            <span className="insight-icon" role="img" aria-label={SEVERITY_LABEL[i.severity]}><Icon size={17} aria-hidden /></span>
            <div>
              <h3>{maskText(i.title)}</h3>
              <p>{maskText(i.detail)}</p>
              {i.link && <Link to={i.link}>Open {i.link.slice(1)}</Link>}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
