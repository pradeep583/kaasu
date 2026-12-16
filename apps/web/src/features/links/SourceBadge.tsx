import { HandCoins, Repeat, Target } from "lucide-react";
import type { Transaction } from "@fin/shared";
import "./links.css";

export const SOURCE_LABELS = { LOAN: "Loan", GOAL: "Goal", SUBSCRIPTION: "Subscription" } as const;
const ICONS = { LOAN: HandCoins, GOAL: Target, SUBSCRIPTION: Repeat };

/** Says which part of the app a transaction came from. */
export function SourceBadge({ type }: { type: Transaction["sourceType"] }) {
  if (!type) return null;
  const Icon = ICONS[type];
  return <span className={`source-badge source-${type.toLowerCase()}`}><Icon size={11} aria-hidden />{SOURCE_LABELS[type]}</span>;
}
