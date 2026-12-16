import type { CadenceValue } from "@fin/shared";
import { addCycle } from "./subscriptions";

export interface DueResult {
  /** Dates that should have a transaction, oldest first. */
  dates: string[];
  /** The date to store as the new nextDate. */
  nextDate: string;
}

/**
 * Every occurrence from `nextDate` up to and including `today` (and not past `endDate`).
 * Capped so a template left untouched for years cannot flood the ledger in one call.
 */
export function dueOccurrences(nextDate: string, cadence: CadenceValue, endDate: string | null, today: string, cap = 60): DueResult {
  const dates: string[] = [];
  let d = nextDate;
  while (d <= today && (!endDate || d <= endDate) && dates.length < cap) {
    dates.push(d);
    d = addCycle(d, cadence);
  }
  return { dates, nextDate: d };
}

/** A template with an end date in the past and nothing left to create is finished. */
export const isFinished = (nextDate: string, endDate: string | null) => endDate !== null && nextDate > endDate;
