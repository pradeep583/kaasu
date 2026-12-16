// Money that comes from a loan, a goal or a subscription is an ordinary transaction that remembers where it
// came from (sourceType + sourceId). That row is the only record of the money: totals, balances, budgets
// and reports all read it.
import { loanSchedule } from "@fin/shared";
import type { Prisma } from "@prisma/client";
import { prisma } from "../db/prisma";
import { normalizeMerchant } from "./merchant";
import { addCycle } from "./subscriptions";

export type SourceType = "LOAN" | "GOAL" | "SUBSCRIPTION";

/** Putting money into a goal moves it; it isn't spending or income. */
export const notGoal: Prisma.TransactionWhereInput = { OR: [{ sourceType: null }, { sourceType: { not: "GOAL" } }] };

const day = (s: string) => new Date(`${s}T00:00:00Z`);
const ymd = (d: Date) => d.toISOString().slice(0, 10);
export const dayBefore = (s: string) => ymd(new Date(day(s).getTime() - 86_400_000));

export async function categoryId(userId: string, name: string): Promise<string | null> {
  const c = await prisma.category.findFirst({ where: { userId, name }, select: { id: true } });
  return c?.id ?? null;
}

export async function hasAccount(userId: string, accountId: string | null | undefined) {
  return Boolean(accountId && (await prisma.account.findFirst({ where: { id: accountId, userId }, select: { id: true } })));
}

interface Linked {
  userId: string;
  accountId: string;
  date: string;
  description: string;
  amountPaise: number;
  categoryId: string | null;
  sourceType: SourceType;
  sourceId: string;
  /** Makes each charge happen once, however often this runs. */
  key: string;
}

export const linkedRow = (t: Linked) => ({
  userId: t.userId, accountId: t.accountId, date: day(t.date), description: t.description, merchant: normalizeMerchant(t.description),
  amountPaise: t.amountPaise, categoryId: t.categoryId, needsReview: false, categorySource: t.categoryId ? "MANUAL" : null,
  sourceType: t.sourceType, sourceId: t.sourceId, dedupeHash: t.key,
});

const post = async (rows: Linked[]) => (rows.length ? (await prisma.transaction.createMany({ data: rows.map(linkedRow), skipDuplicates: true })).count : 0);

/** Write the loan payments and subscription charges that have fallen due. Safe to run as often as you like. */
export async function postDue(userId: string, today: string): Promise<number> {
  let created = 0;

  const loans = await prisma.loan.findMany({ where: { userId, accountId: { not: null } } });
  for (const l of loans) {
    if (!(await hasAccount(userId, l.accountId))) continue;
    const after = l.postedThrough ? ymd(l.postedThrough) : dayBefore(today);
    const terms = { principalPaise: l.principalPaise, annualRatePct: l.annualRatePct, months: l.months, firstPaymentDate: ymd(l.firstPaymentDate), emiPaise: l.emiPaise };
    const due = loanSchedule(terms).filter((p) => p.date > after && p.date <= today);
    if (due.length) {
      const category = await categoryId(userId, "EMI & Loans");
      created += await post(due.map((p) => ({ userId, accountId: l.accountId!, date: p.date, description: `${l.name} EMI`, amountPaise: -p.paymentPaise, categoryId: category, sourceType: "LOAN" as const, sourceId: l.id, key: `loan-${l.id}-${p.date}` })));
    }
    if (today > after) await prisma.loan.update({ where: { id: l.id }, data: { postedThrough: day(today) } });
  }

  const subs = await prisma.subscription.findMany({ where: { userId, source: "MANUAL", status: "ACTIVE", accountId: { not: null }, nextDate: { lte: day(today) } } });
  for (const s of subs) {
    if (!(await hasAccount(userId, s.accountId))) continue;
    const category = s.categoryId ?? (await categoryId(userId, "Subscriptions"));
    const rows: Linked[] = [];
    let d = ymd(s.nextDate);
    for (let i = 0; i < 60 && d <= today; i++) {
      rows.push({ userId, accountId: s.accountId!, date: d, description: s.merchant, amountPaise: -s.amountPaise, categoryId: category, sourceType: "SUBSCRIPTION", sourceId: s.id, key: `sub-${s.id}-${d}` });
      d = addCycle(d, s.cadence);
    }
    created += await post(rows);
    await prisma.subscription.update({ where: { id: s.id }, data: { nextDate: day(d) } });
  }
  return created;
}

/** A linked record is going away: its transactions go with it, or stay as ordinary ones. */
export async function releaseLinked(userId: string, sourceType: SourceType, sourceId: string, keep: boolean) {
  const where = { userId, sourceType, sourceId };
  if (keep) await prisma.transaction.updateMany({ where, data: { sourceType: null, sourceId: null } });
  else await prisma.transaction.deleteMany({ where });
}
