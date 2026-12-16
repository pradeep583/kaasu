import { HandCoins, Repeat, Target } from "lucide-react";
import type { Transaction } from "@fin/shared";
import "./links.css";

export const SOURCE_LABELS = { LOAN: "Loan", GOAL: "Goal", SUBSCRIPTION: "Subscription" } as const;
const ICONS = { LOAN: HandCoins, GOAL: Target, SUBSCRIPTION: Repeat };

/** Which part of the app a transaction came from: just a small icon in lists, with the name in forms and reports. */
export function SourceBadge({ type, labelled = false }: { type: Transaction["sourceType"]; labelled?: boolean }) {
  if (!type) return null;
  const Icon = ICONS[type];
  const label = SOURCE_LABELS[type];
  return (
    <span className={`source-badge source-${type.toLowerCase()}${labelled ? " labelled" : ""}`} title={label} {...(labelled ? {} : { role: "img", "aria-label": label })}>
      <Icon size={labelled ? 11 : 14} aria-hidden />{labelled && label}
    </span>
  );
}
