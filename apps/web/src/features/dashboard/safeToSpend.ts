// "How much can I spend today?": what is left this month, minus bills still to come, shared over the days left.

export interface Bill {
  amountPaise: number;
  /** YYYY-MM-DD of the next time it is due. */
  date: string;
  weekly?: boolean;
}

export interface SafeToSpend {
  perDayPaise: number;
  /** What is left for the rest of the month after bills. Negative when you have gone over. */
  leftPaise: number;
  billsPaise: number;
  /** Days left in the month, counting today. */
  daysLeft: number;
  basis: "budget" | "income";
}

const nextWeek = (date: string) => new Date(Date.parse(`${date}T00:00:00Z`) + 7 * 86_400_000).toISOString().slice(0, 10);

/** Bills falling due between today and the end of this month. A weekly one can fall due several times. */
export function billsDue(bills: Bill[], today: string): number {
  const month = today.slice(0, 7);
  let total = 0;
  for (const bill of bills) {
    let date = bill.date;
    while (date.slice(0, 7) <= month) {
      if (date >= today) total += bill.amountPaise;
      if (!bill.weekly) break;
      date = nextWeek(date);
    }
  }
  return total;
}

/** Uses your budget if you have one, otherwise this month's income. null when there is neither. */
export function safeToSpend(input: { today: string; budgetPaise: number; incomePaise: number; spentPaise: number; bills: Bill[] }): SafeToSpend | null {
  const base = input.budgetPaise || input.incomePaise;
  if (!base) return null;
  const [year, month, day] = input.today.split("-").map(Number);
  const daysLeft = new Date(Date.UTC(year!, month!, 0)).getUTCDate() - day! + 1;
  const billsPaise = billsDue(input.bills, input.today);
  const leftPaise = base - input.spentPaise - billsPaise;
  // Whole rupees, rounded down.
  const perDayPaise = leftPaise > 0 ? Math.floor(leftPaise / daysLeft / 100) * 100 : 0;
  return { perDayPaise, leftPaise, billsPaise, daysLeft, basis: input.budgetPaise ? "budget" : "income" };
}
