// A goal's own figures follow its transactions, so editing or removing one in Activity updates the goal.
import type { Prisma, Transaction } from "@prisma/client";
import { HttpError } from "../middleware/common";

async function bump(tx: Prisma.TransactionClient, goalId: string, by: number) {
  const g = await tx.goal.update({ where: { id: goalId }, data: { savedPaise: { increment: by } } });
  if (g.savedPaise < 0) throw new HttpError(400, "Remove the later withdrawal from this goal first.");
}

export async function goalTransactionRemoved(tx: Prisma.TransactionClient, t: Transaction) {
  if (t.sourceType !== "GOAL" || !t.sourceId) return;
  const c = await tx.goalContribution.findFirst({ where: { goalId: t.sourceId, transactionId: t.id } });
  if (!c) return;
  await tx.goalContribution.delete({ where: { id: c.id } });
  await bump(tx, t.sourceId, -c.amountPaise);
}

/** Money leaving the account is money added to the goal, so the signs are opposite. */
export async function goalTransactionAdded(tx: Prisma.TransactionClient, t: Transaction) {
  if (t.sourceType !== "GOAL" || !t.sourceId) return;
  if (!(await tx.goal.findFirst({ where: { id: t.sourceId, userId: t.userId } }))) return;
  await tx.goalContribution.create({ data: { goalId: t.sourceId, amountPaise: -t.amountPaise, date: t.date, transactionId: t.id } });
  await bump(tx, t.sourceId, -t.amountPaise);
}
