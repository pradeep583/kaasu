export type DueTone = "overdue" | "soon" | "later";

/** Badge text for a renewal: "Due today", "Due tomorrow", "Due in 5 days", "In 3 weeks". */
export function dueLabel(days: number): { text: string; tone: DueTone } {
  if (days < 0) return { text: days === -1 ? "Was due yesterday" : `Was due ${-days} days ago`, tone: "overdue" };
  if (days === 0) return { text: "Due today", tone: "soon" };
  if (days === 1) return { text: "Due tomorrow", tone: "soon" };
  if (days <= 7) return { text: `Due in ${days} days`, tone: days <= 3 ? "soon" : "later" };
  if (days < 60) return { text: days < 14 ? `In ${days} days` : `In ${Math.round(days / 7)} weeks`, tone: "later" };
  return { text: `In ${Math.round(days / 30)} months`, tone: "later" };
}

/** "2027-01-03" -> { day: "3", month: "Jan" } without timezone drift. */
export function dateParts(ymd: string): { day: string; month: string } {
  const d = new Date(`${ymd}T00:00:00Z`);
  return { day: String(d.getUTCDate()), month: d.toLocaleString("en-IN", { month: "short", timeZone: "UTC" }) };
}
