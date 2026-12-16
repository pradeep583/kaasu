import { Router } from "express";
import { prisma } from "../db/prisma";
import { HttpError, requireAuth, uid, wrap } from "../middleware/common";
import { BACKUP_VERSION, BackupError, backupSchema, planRestore } from "../services/backup";

export const backupRouter = Router();
backupRouter.use(requireAuth);

const ymd = (d: Date) => d.toISOString().slice(0, 10);

backupRouter.get(
  "/",
  wrap(async (req, res) => {
    const userId = uid(req);
    const where = { userId };
    const [user, accounts, categories, transactions, recurring, rules, merchantMemory, budgets, subscriptions, holdings, goals, ious, challenges, mappingTemplates, loans] = await Promise.all([
      prisma.user.findUnique({ where: { id: userId }, select: { monthlyBudgetPaise: true } }),
      prisma.account.findMany({ where }),
      prisma.category.findMany({ where }),
      prisma.transaction.findMany({ where, orderBy: [{ date: "asc" }, { createdAt: "asc" }] }),
      prisma.recurringTransaction.findMany({ where }),
      prisma.rule.findMany({ where }),
      prisma.merchantMemory.findMany({ where }),
      prisma.budget.findMany({ where }),
      prisma.subscription.findMany({ where }),
      prisma.holding.findMany({ where }),
      prisma.goal.findMany({ where, include: { contributions: true } }),
      prisma.iou.findMany({ where }),
      prisma.challenge.findMany({ where }),
      prisma.mappingTemplate.findMany({ where }),
      prisma.loan.findMany({ where }),
    ]);
    res.json({
      version: BACKUP_VERSION,
      exportedAt: new Date().toISOString(),
      monthlyBudgetPaise: user?.monthlyBudgetPaise ?? null,
      accounts, categories,
      transactions: transactions.map((t) => ({ ...t, date: ymd(t.date) })),
      recurring, rules, merchantMemory, budgets, subscriptions, holdings, goals, ious, challenges, mappingTemplates, loans,
    });
  }),
);

/** Replaces everything you have with what is in the file. All or nothing. */
backupRouter.post(
  "/restore",
  wrap(async (req, res) => {
    const userId = uid(req);
    if (req.body?.confirm !== "REPLACE") throw new HttpError(400, "Restoring replaces your data, so it must be confirmed");
    const parsed = backupSchema.safeParse(req.body.backup);
    if (!parsed.success) {
      const first = parsed.error.issues[0]!;
      throw new HttpError(400, `That isn't a Kaasu backup (${first.path.join(".") || "file"}: ${first.message})`);
    }
    const b = parsed.data;

    try {
      await prisma.$transaction(
        async (tx) => {
          const where = { userId };
          await tx.transaction.deleteMany({ where });
          await tx.recurringTransaction.deleteMany({ where });
          await tx.rule.deleteMany({ where });
          await tx.merchantMemory.deleteMany({ where });
          await tx.budget.deleteMany({ where });
          await tx.subscription.deleteMany({ where });
          await tx.import.deleteMany({ where });
          await tx.mappingTemplate.deleteMany({ where });
          await tx.holding.deleteMany({ where });
          await tx.goal.deleteMany({ where });
          await tx.iou.deleteMany({ where });
          await tx.challenge.deleteMany({ where });
          await tx.loan.deleteMany({ where });
          await tx.category.deleteMany({ where });
          await tx.account.deleteMany({ where });

          // Anything still using one of these IDs belongs to someone else.
          const taken = new Set<string>();
          const ids = (rows: { id: string }[]) => ({ where: { id: { in: rows.map((r) => r.id) } }, select: { id: true } });
          for (const rows of [
            await tx.account.findMany(ids(b.accounts)),
            await tx.category.findMany(ids(b.categories)),
            await tx.recurringTransaction.findMany(ids(b.recurring)),
            await tx.transaction.findMany(ids(b.transactions)),
            await tx.loan.findMany(ids(b.loans.flatMap((r) => (r.id ? [{ id: r.id }] : [])))),
            await tx.goal.findMany(ids(b.goals.flatMap((r) => (r.id ? [{ id: r.id }] : [])))),
            await tx.subscription.findMany(ids(b.subscriptions.flatMap((r) => (r.id ? [{ id: r.id }] : [])))),
          ]) rows.forEach((r) => taken.add(r.id));

          const p = planRestore(b, userId, taken);
          await tx.account.createMany({ data: p.accounts });
          await tx.category.createMany({ data: p.categories });
          await tx.recurringTransaction.createMany({ data: p.recurring });
          await tx.transaction.createMany({ data: p.transactions });
          await tx.rule.createMany({ data: p.rules });
          await tx.merchantMemory.createMany({ data: p.merchantMemory });
          await tx.budget.createMany({ data: p.budgets });
          await tx.subscription.createMany({ data: p.subscriptions });
          await tx.holding.createMany({ data: p.holdings });
          for (const g of p.goals) await tx.goal.create({ data: g });
          await tx.iou.createMany({ data: p.ious });
          await tx.challenge.createMany({ data: p.challenges });
          await tx.mappingTemplate.createMany({ data: p.mappingTemplates });
          await tx.loan.createMany({ data: p.loans });
          await tx.user.update({ where: { id: userId }, data: { monthlyBudgetPaise: p.monthlyBudgetPaise } });
        },
        { timeout: 60_000 },
      );
    } catch (e) {
      if (e instanceof BackupError) throw new HttpError(400, e.message);
      if ((e as { code?: string }).code === "P2002") throw new HttpError(400, "The file has the same entry twice. Nothing was changed.");
      throw e;
    }
    res.json({ accounts: b.accounts.length, transactions: b.transactions.length, goals: b.goals.length, ious: b.ious.length });
  }),
);
