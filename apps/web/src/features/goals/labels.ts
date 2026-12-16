import { formatINR, type GoalView } from "@fin/shared";

export const longDate = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const monthYear = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });

/** One or two plain sentences about where a goal stands and what to do next. */
export function goalAdvice(g: GoalView): string {
  if (g.status === "reached") return "Reached. Well done.";
  const monthly = `${formatINR(g.suggestedMonthlyPaise)} a month`;
  if (g.status === "overdue") return `The date passed on ${longDate(g.deadline!)} with ${formatINR(g.remainingPaise)} to go. Pick a new date.`;
  const need = g.deadline ? `Put aside ${monthly} to make ${longDate(g.deadline)}.` : `${monthly} gets you there in a year.`;
  if (!g.projectedDate) return need;
  const pace = `At your pace of ${formatINR(g.pacePaise!)} a month you'll get there around ${monthYear(g.projectedDate)}.`;
  return g.status === "behind" ? `${pace} ${need}` : pace;
}
